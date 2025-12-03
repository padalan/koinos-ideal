const express = require('express');
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const router = express.Router();

// Import custom error classes
const { ValidationError, NotFoundError } = require('../middleware/errorHandler');

/**
 * Path to the items data file
 * @constant {string}
 */
const DATA_PATH = path.join(__dirname, '../../../data/items.json');

/**
 * In-memory cache for items data
 * Reduces file I/O operations and improves performance
 * @type {Array|null}
 */
let dataCache = null;

/**
 * File watcher instance to monitor changes to the data file
 * Automatically invalidates cache when the file is modified
 * @type {fs.FSWatcher|null}
 */
let fileWatcher = null;

/**
 * Initializes the file watcher to monitor changes to items.json
 * When the file changes, the cache is invalidated to ensure data consistency
 * 
 * This function is called once when the module loads and sets up automatic
 * cache invalidation whenever the data file is modified externally.
 */
function initializeFileWatcher() {
  if (fileWatcher) {
    return; // Watcher already initialized
  }

  try {
    fileWatcher = fsSync.watch(DATA_PATH, (eventType) => {
      // Invalidate cache on any file change (rename or change events)
      if (eventType === 'change' || eventType === 'rename') {
        console.log(`[Cache] Data file changed, invalidating cache`);
        dataCache = null;
      }
    });

    fileWatcher.on('error', (error) => {
      console.error('[Cache] File watcher error:', error);
    });

    console.log(`[Cache] File watcher initialized for ${DATA_PATH}`);
  } catch (error) {
    console.error('[Cache] Failed to initialize file watcher:', error.message);
  }
}

/**
 * Reads items data from the JSON file using async/await
 * Implements in-memory caching to improve performance:
 * - First call: reads from file and caches the result
 * - Subsequent calls: returns cached data
 * - Cache is invalidated when file changes (via fs.watch)
 * 
 * @async
 * @returns {Promise<Array>} Array of item objects
 * @throws {Error} If file cannot be read or JSON is invalid
 */
async function readData() {
  // Return cached data if available
  if (dataCache !== null) {
    console.log('[Cache] Returning cached data');
    return dataCache;
  }

  try {
    // Read file asynchronously (non-blocking)
    console.log('[Cache] Reading data from file');
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const data = JSON.parse(raw);
    
    // Cache the parsed data
    dataCache = data;
    
    return data;
  } catch (error) {
    console.error('[Error] Failed to read data file:', error.message);
    throw new Error(`Failed to read items data: ${error.message}`);
  }
}

/**
 * Writes items data to the JSON file asynchronously
 * Uses atomic write (write to temp + rename) to ensure data integrity
 * Automatically invalidates the cache after writing
 * 
 * @async
 * @param {Array} data - Array of item objects to write
 * @throws {Error} If file cannot be written
 */
async function writeData(data) {
  const tempPath = `${DATA_PATH}.tmp`;
  try {
    // Write to temp file first
    await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
    // Rename temp file to actual file (atomic operation)
    await fs.rename(tempPath, DATA_PATH);
    
    // Invalidate cache after write to ensure next read gets fresh data
    dataCache = null;
    console.log('[Cache] Data written to file (atomic), cache invalidated');
  } catch (error) {
    console.error('[Error] Failed to write data file:', error.message);
    // Try to clean up temp file if it exists
    try { await fs.unlink(tempPath); } catch (e) {}
    throw new Error(`Failed to write items data: ${error.message}`);
  }
}

/**
 * Validates an item object for required fields and data types
 * 
 * Validation rules:
 * - name: must be a non-empty string
 * - price: must be a number >= 0
 * - category: must be a non-empty string
 * 
 * @param {Object} item - The item object to validate
 * @returns {Object} Validation result with structure:
 *   - valid {boolean}: true if all validations pass, false otherwise
 *   - errors {Array<string>}: array of error messages (empty if valid)
 * 
 * @example
 * const result = validateItem({ name: 'Widget', price: 9.99, category: 'Tools' });
 * // Returns: { valid: true, errors: [] }
 * 
 * const result = validateItem({ name: '', price: -5 });
 * // Returns: { valid: false, errors: ['name is required and must be a non-empty string', ...] }
 */
function validateItem(item) {
  const errors = [];

  // Validate name: required string, non-empty, max 100 chars
  if (!item.name || typeof item.name !== 'string' || item.name.trim() === '') {
    errors.push('name is required and must be a non-empty string');
  } else if (item.name.trim().length > 100) {
    errors.push('name must be 100 characters or less');
  }

  // Validate price: required number >= 0, max 999,999.99, 2 decimal places
  if (typeof item.price !== 'number' || isNaN(item.price)) {
    errors.push('price is required and must be a number');
  } else if (item.price < 0) {
    errors.push('price must be greater than or equal to 0');
  } else if (item.price > 999999.99) {
    errors.push('price must be less than 1,000,000');
  } else {
    // Check decimal places (allow 0 or up to 2)
    // Note: This simple check works for standard numbers. 
    // For scientific notation or extreme precision, more robust logic might be needed.
    const priceStr = item.price.toString();
    if (priceStr.includes('.') && priceStr.split('.')[1].length > 2) {
      errors.push('price must have at most 2 decimal places');
    }
  }

  // Validate category: required string, non-empty, max 50 chars
  if (!item.category || typeof item.category !== 'string' || item.category.trim() === '') {
    errors.push('category is required and must be a non-empty string');
  } else if (item.category.trim().length > 50) {
    errors.push('category must be 50 characters or less');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * GET /api/items
 * 
 * Retrieves a list of items with support for pagination and search
 * 
 * Query Parameters:
 * - page {number}: Page number (1-based, default: 1)
 * - pageSize {number}: Number of items per page (default: 10, max: 100)
 * - q {string}: Search query to filter items by name or category (case-insensitive)
 * 
 * Response:
 * - items {Array}: Array of item objects for the current page
 * - pagination {Object}: Metadata about pagination
 *   - page {number}: Current page number
 *   - pageSize {number}: Items per page
 *   - totalItems {number}: Total number of items (after filtering)
 *   - totalPages {number}: Total number of pages
 * 
 * @example
 * GET /api/items?page=2&pageSize=5&q=laptop
 */
router.get('/', async (req, res, next) => {
  try {
    // Read data from file (or cache)
    const data = await readData();
    
    // Extract and parse query parameters
    const { page = 1, pageSize = 10, q } = req.query;
    
    // Parse pagination parameters with validation
    const pageNum = Math.max(1, parseInt(page) || 1);
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize) || 10));
    
    let results = data;

    // Apply search filter if query parameter is provided
    if (q && typeof q === 'string' && q.trim() !== '') {
      const searchQuery = q.toLowerCase().trim();
      results = results.filter(item => {
        // Search in both name and category fields (case-insensitive)
        const nameMatch = item.name && item.name.toLowerCase().includes(searchQuery);
        const categoryMatch = item.category && item.category.toLowerCase().includes(searchQuery);
        return nameMatch || categoryMatch;
      });
    }

    // Calculate pagination metadata
    const totalItems = results.length;
    const totalPages = Math.ceil(totalItems / pageSizeNum);
    const startIndex = (pageNum - 1) * pageSizeNum;
    const endIndex = startIndex + pageSizeNum;

    // Apply pagination
    const paginatedResults = results.slice(startIndex, endIndex);

    // Return response with items and pagination metadata
    res.json({
      items: paginatedResults,
      pagination: {
        page: pageNum,
        pageSize: pageSizeNum,
        totalItems,
        totalPages
      }
    });
  } catch (err) {
    // Pass errors to Express error handler middleware
    next(err);
  }
});

/**
 * GET /api/items/:id
 * 
 * Retrieves a single item by its ID
 * 
 * URL Parameters:
 * - id {number}: The unique identifier of the item
 * 
 * Response:
 * - 200: Returns the item object
 * - 404: Item not found
 * 
 * @example
 * GET /api/items/123
 */
router.get('/:id', async (req, res, next) => {
  try {
    // Read data from file (or cache)
    const data = await readData();
    
    // Parse ID from URL parameter
    const itemId = parseInt(req.params.id);
    
    // Validate ID is a valid number
    if (isNaN(itemId)) {
      throw new ValidationError('Invalid item ID');
    }
    
    // Find item by ID
    const item = data.find(i => i.id === itemId);
    
    // Return 404 if item not found
    if (!item) {
      throw new NotFoundError('Item not found');
    }
    
    // Return the found item
    res.json(item);
  } catch (err) {
    // Pass errors to Express error handler middleware
    next(err);
  }
});

/**
 * POST /api/items
 * 
 * Creates a new item with validation
 * 
 * Request Body:
 * - name {string}: Item name (required, non-empty)
 * - price {number}: Item price (required, >= 0)
 * - category {string}: Item category (required, non-empty)
 * 
 * Response:
 * - 201: Returns the created item with generated ID
 * - 400: Validation errors
 * 
 * @example
 * POST /api/items
 * Body: { "name": "Laptop", "price": 999.99, "category": "Electronics" }
 */
router.post('/', async (req, res, next) => {
  try {
    // Extract item data from request body
    const itemData = req.body;
    
    // Validate the item data
    const validation = validateItem(itemData);
        // Return 400 Bad Request if validation fails
      if (!validation.valid) {
        throw new ValidationError('Validation failed', validation.errors);
      }
    
    // Read current data
    const data = await readData();
    
    // Create new item with generated ID
    // Using timestamp + random number to reduce collision risk
    const newItem = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      name: itemData.name.trim(),
      price: itemData.price,
      category: itemData.category.trim()
    };
    
    // Add new item to data array
    data.push(newItem);
    
    // Write updated data to file
    await writeData(data);
    
    // Return created item with 201 status
    res.status(201).json(newItem);
  } catch (err) {
    // Pass errors to Express error handler middleware
    next(err);
  }
});

// Initialize file watcher when module loads
initializeFileWatcher();

/**
 * Closes the file watcher to prevent memory leaks and open handles
 * particularly useful for testing environments
 */
router.closeFileWatcher = function() {
  if (fileWatcher) {
    fileWatcher.close();
    fileWatcher = null;
    console.log('[Cache] File watcher closed');
  }
};

// Export the router for use in the main application
module.exports = router;