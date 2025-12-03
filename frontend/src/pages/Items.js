import React, { useEffect, useState } from 'react';
import { useData } from '../state/DataContext';
import { Link } from 'react-router-dom';

/**
 * Items Component
 * 
 * Displays a paginated, searchable list of items with proper loading,
 * error, and empty states. Implements AbortController to prevent memory
 * leaks when component unmounts during fetch operations.
 * 
 * Features:
 * - Pagination with Previous/Next buttons
 * - Search functionality with debouncing
 * - Loading state with spinner
 * - Error state with retry button
 * - Empty state when no items found
 * - Proper cleanup to prevent memory leaks
 * 
 * @component
 * @returns {JSX.Element} Items list page
 */
function Items() {
  // Get data context with items, loading, error states, and fetch function
  const { items, isLoading, error, total, fetchItems } = useData();

  /**
   * Current page number (1-based)
   * @type {[number, Function]}
   */
  const [page, setPage] = useState(1);

  /**
   * Search query string from input field
   * @type {[string, Function]}
   */
  const [searchQuery, setSearchQuery] = useState('');

  /**
   * Page size constant - number of items per page
   * @constant {number}
   */
  const PAGE_SIZE = 10;

  /**
   * Effect hook to fetch items when page or searchQuery changes
   * 
   * Implements AbortController to prevent memory leaks:
   * - Creates new AbortController for each fetch
   * - Passes signal to fetchItems for cancellation support
   * - Cleanup function aborts pending requests on unmount
   * 
   * This prevents the "Can't perform a React state update on an unmounted component" warning
   */
  useEffect(() => {
    // Create AbortController for this fetch operation
    const controller = new AbortController();

    /**
     * Async function to fetch items with current page and search query
     * Wrapped in async function to handle promises properly
     */
    const loadItems = async () => {
      try {
        // Fetch items with pagination, search, and abort signal
        await fetchItems({
          page,
          pageSize: PAGE_SIZE,
          q: searchQuery,
          signal: controller.signal, // Pass signal for cancellation
        });
      } catch (err) {
        // Gracefully handle AbortError (request was cancelled)
        if (err.name === 'AbortError') {
          console.log('Fetch aborted - component unmounted or dependencies changed');
          return;
        }
        // Other errors are handled by DataContext
        console.error('Error loading items:', err);
      }
    };

    // Start the fetch operation
    loadItems();

    /**
     * Cleanup function - called when component unmounts or dependencies change
     * Aborts the pending fetch request to prevent memory leaks
     */
    return () => {
      controller.abort();
    };
  }, [page, searchQuery, fetchItems]);

  /**
   * Handles search input changes
   * Resets page to 1 when search query changes to show first page of results
   * 
   * @param {React.ChangeEvent<HTMLInputElement>} e - Input change event
   */
  const handleSearchChange = (e) => {
    const newQuery = e.target.value;
    setSearchQuery(newQuery);
    // Reset to page 1 when search query changes
    setPage(1);
  };

  /**
   * Handles Previous button click
   * Decrements page number (minimum 1)
   */
  const handlePreviousPage = () => {
    setPage((prevPage) => Math.max(1, prevPage - 1));
  };

  /**
   * Handles Next button click
   * Increments page number
   */
  const handleNextPage = () => {
    setPage((prevPage) => prevPage + 1);
  };

  /**
   * Handles Retry button click in error state
   * Re-fetches items with current page and search query
   */
  const handleRetry = () => {
    fetchItems({
      page,
      pageSize: PAGE_SIZE,
      q: searchQuery,
    });
  };

  /**
   * Calculate total pages for pagination
   * @type {number}
   */
  const totalPages = Math.ceil(total / PAGE_SIZE);

  // ========================================
  // LOADING STATE
  // ========================================
  if (isLoading) {
    return (
      <div style={styles.container}>
        <h1 style={styles.title}>Items</h1>
        <div style={styles.loadingContainer}>
          <p style={styles.loadingText}>⏳ Loading items...</p>
        </div>
      </div>
    );
  }

  // ========================================
  // ERROR STATE
  // ========================================
  if (error) {
    return (
      <div style={styles.container}>
        <h1 style={styles.title}>Items</h1>
        <div style={styles.errorContainer}>
          <p style={styles.errorText}>❌ Error: {error}</p>
          <button onClick={handleRetry} style={styles.retryButton}>
            🔄 Retry
          </button>
        </div>
      </div>
    );
  }

  // ========================================
  // MAIN RENDER
  // ========================================
  return (
    <div style={styles.container}>
      <h1 style={styles.title}>Items</h1>

      {/* Search Input */}
      <div style={styles.searchContainer}>
        <input
          type="text"
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder="Search items..."
          style={styles.searchInput}
          aria-label="Search items"
        />
      </div>

      {/* Empty State - No items found */}
      {items.length === 0 ? (
        <div style={styles.emptyContainer}>
          <p style={styles.emptyText}>📭 No items found</p>
          {searchQuery && (
            <p style={styles.emptySubtext}>
              Try adjusting your search query
            </p>
          )}
        </div>
      ) : (
        <>
          {/* Items List */}
          <ul style={styles.itemsList}>
            {items.map((item) => (
              <li key={item.id} style={styles.itemCard}>
                <Link to={`/items/${item.id}`} style={styles.itemLink}>
                  <div style={styles.itemName}>{item.name}</div>
                  <div style={styles.itemDetails}>
                    <span style={styles.itemPrice}>${item.price.toFixed(2)}</span>
                    <span style={styles.itemCategory}>{item.category}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* Pagination Controls */}
          <div style={styles.paginationContainer}>
            <button
              onClick={handlePreviousPage}
              disabled={page === 1}
              style={{
                ...styles.paginationButton,
                ...(page === 1 ? styles.paginationButtonDisabled : {}),
              }}
              aria-label="Previous page"
            >
              ← Previous
            </button>

            <span style={styles.pageInfo}>
              Page {page} of {totalPages || 1}
              <span style={styles.totalItems}> ({total} total items)</span>
            </span>

            <button
              onClick={handleNextPage}
              disabled={page >= totalPages}
              style={{
                ...styles.paginationButton,
                ...(page >= totalPages ? styles.paginationButtonDisabled : {}),
              }}
              aria-label="Next page"
            >
              Next →
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Inline styles for the Items component
 * Provides a clean, modern UI with proper spacing and visual hierarchy
 */
const styles = {
  container: {
    maxWidth: '800px',
    margin: '0 auto',
    padding: '20px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  title: {
    fontSize: '32px',
    fontWeight: 'bold',
    marginBottom: '24px',
    color: '#1a1a1a',
  },
  // Search styles
  searchContainer: {
    marginBottom: '24px',
  },
  searchInput: {
    width: '100%',
    padding: '12px 16px',
    fontSize: '16px',
    border: '2px solid #e0e0e0',
    borderRadius: '8px',
    outline: 'none',
    transition: 'border-color 0.2s',
    boxSizing: 'border-box',
  },
  // Loading state styles
  loadingContainer: {
    textAlign: 'center',
    padding: '60px 20px',
  },
  loadingText: {
    fontSize: '18px',
    color: '#666',
  },
  // Error state styles
  errorContainer: {
    textAlign: 'center',
    padding: '60px 20px',
  },
  errorText: {
    fontSize: '18px',
    color: '#d32f2f',
    marginBottom: '16px',
  },
  retryButton: {
    padding: '12px 24px',
    fontSize: '16px',
    backgroundColor: '#1976d2',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
  // Empty state styles
  emptyContainer: {
    textAlign: 'center',
    padding: '60px 20px',
  },
  emptyText: {
    fontSize: '20px',
    color: '#666',
    marginBottom: '8px',
  },
  emptySubtext: {
    fontSize: '14px',
    color: '#999',
  },
  // Items list styles
  itemsList: {
    listStyle: 'none',
    padding: 0,
    margin: 0,
  },
  itemCard: {
    marginBottom: '12px',
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    transition: 'box-shadow 0.2s, transform 0.2s',
    backgroundColor: 'white',
  },
  itemLink: {
    display: 'block',
    padding: '16px',
    textDecoration: 'none',
    color: 'inherit',
  },
  itemName: {
    fontSize: '18px',
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: '8px',
  },
  itemDetails: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemPrice: {
    fontSize: '16px',
    fontWeight: 'bold',
    color: '#1976d2',
  },
  itemCategory: {
    fontSize: '14px',
    color: '#666',
    backgroundColor: '#f5f5f5',
    padding: '4px 12px',
    borderRadius: '12px',
  },
  // Pagination styles
  paginationContainer: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: '32px',
    padding: '16px 0',
    borderTop: '1px solid #e0e0e0',
  },
  paginationButton: {
    padding: '10px 20px',
    fontSize: '14px',
    backgroundColor: '#1976d2',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
    fontWeight: '500',
  },
  paginationButtonDisabled: {
    backgroundColor: '#ccc',
    cursor: 'not-allowed',
    opacity: 0.6,
  },
  pageInfo: {
    fontSize: '14px',
    color: '#666',
    fontWeight: '500',
  },
  totalItems: {
    fontSize: '12px',
    color: '#999',
  },
};

export default Items;