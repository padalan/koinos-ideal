import React, { createContext, useCallback, useContext, useState } from 'react';

/**
 * Data Context for managing global application state
 * Provides items data, loading state, error state, and total count
 * @type {React.Context}
 */
const DataContext = createContext();

/**
 * DataProvider Component
 * 
 * Provides global state management for items data with loading and error handling.
 * Wraps the application to make data accessible to all child components.
 * 
 * State Management:
 * - items: Array of item objects fetched from the API
 * - isLoading: Boolean indicating if a fetch operation is in progress
 * - error: Error message string or null if no error
 * - total: Total count of items available (for pagination)
 * 
 * @param {Object} props - Component props
 * @param {React.ReactNode} props.children - Child components to wrap
 * @returns {JSX.Element} Provider component
 * 
 * @example
 * <DataProvider>
 *   <App />
 * </DataProvider>
 */
export function DataProvider({ children }) {
  /**
   * Array of items fetched from the API
   * @type {[Array, Function]}
   */
  const [items, setItems] = useState([]);

  /**
   * Loading state - true while fetching data
   * @type {[boolean, Function]}
   */
  const [isLoading, setIsLoading] = useState(false);

  /**
   * Error message or null if no error occurred
   * @type {[string|null, Function]}
   */
  const [error, setError] = useState(null);

  /**
   * Total count of items available (used for pagination)
   * @type {[number, Function]}
   */
  const [total, setTotal] = useState(0);

  /**
   * Fetches items from the API with support for pagination, search, and cancellation
   * 
   * Features:
   * - Pagination support via page and pageSize parameters
   * - Search functionality via q parameter
   * - Request cancellation via AbortSignal
   * - Automatic loading state management
   * - Error handling with user-friendly messages
   * - Graceful handling of aborted requests
   * 
   * @async
   * @function fetchItems
   * @param {Object} options - Fetch options
   * @param {number} [options.page=1] - Page number (1-based)
   * @param {number} [options.pageSize=10] - Number of items per page
   * @param {string} [options.q] - Search query string
   * @param {AbortSignal} [options.signal] - AbortSignal for request cancellation
   * @returns {Promise<void>}
   * 
   * @example
   * // Fetch first page with default page size
   * await fetchItems({ page: 1, pageSize: 10 });
   * 
   * @example
   * // Fetch with search query
   * await fetchItems({ page: 1, pageSize: 10, q: 'laptop' });
   * 
   * @example
   * // Fetch with AbortController for cancellation
   * const controller = new AbortController();
   * await fetchItems({ page: 1, pageSize: 10, signal: controller.signal });
   * // Later: controller.abort();
   */
  const fetchItems = useCallback(async (options = {}) => {
    // Extract options with defaults
    const { page = 1, pageSize = 10, q, signal } = options;

    // Set loading state to true at the start of fetch
    setIsLoading(true);
    // Clear any previous errors
    setError(null);

    try {
      // Build query string using URLSearchParams
      const params = new URLSearchParams();
      
      // Add pagination parameters
      params.append('page', page.toString());
      params.append('pageSize', pageSize.toString());
      
      // Add search query if provided
      if (q && q.trim() !== '') {
        params.append('q', q.trim());
      }

      // Construct full URL with query parameters
      const url = `http://localhost:3001/api/items?${params.toString()}`;

      // Fetch data from API with optional AbortSignal
      const response = await fetch(url, {
        signal, // Pass AbortSignal for request cancellation
      });

      // Check if response is successful
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // Parse JSON response
      const data = await response.json();

      // Update state with fetched data
      // API returns { items: [...], pagination: { total, ... } }
      setItems(data.items || []);
      setTotal(data.pagination?.totalItems || 0);
      
      // Clear error on successful fetch
      setError(null);

    } catch (err) {
      // Handle AbortError gracefully (user cancelled the request)
      if (err.name === 'AbortError') {
        console.log('Fetch aborted by user');
        // Don't set error state for aborted requests
        return;
      }

      // Handle other errors
      console.error('Error fetching items:', err);
      
      // Set user-friendly error message
      const errorMessage = err.message || 'Failed to fetch items. Please try again.';
      setError(errorMessage);
      
      // Clear items and total on error
      setItems([]);
      setTotal(0);

    } finally {
      // Always set loading to false when fetch completes (success or error)
      setIsLoading(false);
    }
  }, []);

  /**
   * Context value object containing all state and functions
   * Available to all components that use the useData hook
   */
  const contextValue = {
    items,        // Array of item objects
    isLoading,    // Boolean loading state
    error,        // Error message or null
    total,        // Total count of items
    fetchItems,   // Function to fetch items
  };

  return (
    <DataContext.Provider value={contextValue}>
      {children}
    </DataContext.Provider>
  );
}

/**
 * Custom hook to access the Data Context
 * 
 * Provides access to items data, loading state, error state, and fetchItems function.
 * Must be used within a DataProvider component.
 * 
 * @returns {Object} Context value object
 * @returns {Array} return.items - Array of item objects
 * @returns {boolean} return.isLoading - Loading state
 * @returns {string|null} return.error - Error message or null
 * @returns {number} return.total - Total count of items
 * @returns {Function} return.fetchItems - Function to fetch items
 * 
 * @throws {Error} If used outside of DataProvider
 * 
 * @example
 * function MyComponent() {
 *   const { items, isLoading, error, fetchItems } = useData();
 *   
 *   useEffect(() => {
 *     fetchItems({ page: 1, pageSize: 10 });
 *   }, [fetchItems]);
 *   
 *   if (isLoading) return <div>Loading...</div>;
 *   if (error) return <div>Error: {error}</div>;
 *   
 *   return (
 *     <ul>
 *       {items.map(item => <li key={item.id}>{item.name}</li>)}
 *     </ul>
 *   );
 * }
 */
export const useData = () => {
  const context = useContext(DataContext);
  
  // Error handling: ensure hook is used within DataProvider
  if (context === undefined) {
    throw new Error(
      'useData must be used within a DataProvider. ' +
      'Wrap your component tree with <DataProvider> to use this hook.'
    );
  }
  
  return context;
};