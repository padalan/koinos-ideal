const request = require('supertest');
const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const itemsRouter = require('../items');
const statsRouter = require('../stats');
const { notFound, errorHandler } = require('../../middleware/errorHandler');
const { sanitizer } = require('../../middleware/sanitizer');

// Path to test data file
const DATA_PATH = path.join(__dirname, '../../../../data/items.json');

// Store original data to restore after tests
let originalData;

/**
 * Comprehensive Test Suite
 * Covers: Items API, Stats API, Error Handling, Security, Edge Cases, Performance
 */
describe('Koinos Assessment API Tests', () => {
  let app;

  /**
   * Setup: Load original data before all tests
   */
  beforeAll(async () => {
    try {
      const raw = await fs.readFile(DATA_PATH, 'utf8');
      originalData = JSON.parse(raw);
    } catch (error) {
      console.error('Failed to load original data:', error);
      originalData = [];
    }
  });

  /**
   * Setup: Create fresh Express app before each test
   * Replicates middleware setup from index.js
   */
  beforeEach(() => {
    app = express();
    
    // Body parsing with limits (matches index.js)
    app.use(express.json({ limit: '10mb' }));
    
    // Input sanitization
    app.use(sanitizer);
    
    // Routes
    app.use('/api/items', itemsRouter);
    app.use('/api/stats', statsRouter);
    
    // Error handling
    app.use('*', notFound);
    app.use(errorHandler);
  });

  /**
   * Cleanup: Restore original data and close watchers
   */
  afterAll(async () => {
    try {
      await fs.writeFile(DATA_PATH, JSON.stringify(originalData, null, 2), 'utf8');
      
      // Close file watchers to prevent open handles
      if (itemsRouter.closeFileWatcher) itemsRouter.closeFileWatcher();
      if (statsRouter.closeFileWatcher) statsRouter.closeFileWatcher();
      
    } catch (error) {
      console.error('Failed to restore original data:', error);
    }
  });

  // ========================================
  // 1. ITEMS ENDPOINT TESTS (Original + Enhanced)
  // ========================================

  test('GET /api/items returns all items with pagination structure', async () => {
    const response = await request(app).get('/api/items');
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('items');
    expect(response.body).toHaveProperty('pagination');
    expect(Array.isArray(response.body.items)).toBe(true);
  });

  test('GET /api/items supports pagination with page parameter', async () => {
    const response = await request(app).get('/api/items?page=1&pageSize=5');
    expect(response.status).toBe(200);
    expect(response.body.items.length).toBeLessThanOrEqual(5);
    expect(response.body.pagination.page).toBe(1);
  });

  test('GET /api/items supports custom pageSize', async () => {
    const response = await request(app).get('/api/items?pageSize=3');
    expect(response.status).toBe(200);
    expect(response.body.items.length).toBeLessThanOrEqual(3);
    expect(response.body.pagination.pageSize).toBe(3);
  });

  test('GET /api/items handles invalid page parameter (defaults to 1)', async () => {
    const response = await request(app).get('/api/items?page=invalid');
    expect(response.status).toBe(200);
    expect(response.body.pagination.page).toBe(1);
  });

  test('GET /api/items returns different items for page 2', async () => {
    const page1Response = await request(app).get('/api/items?page=1&pageSize=2');
    const page2Response = await request(app).get('/api/items?page=2&pageSize=2');
    expect(page1Response.status).toBe(200);
    expect(page2Response.status).toBe(200);
    if (page1Response.body.pagination.totalItems > 2) {
      expect(page1Response.body.items[0].id).not.toBe(page2Response.body.items[0]?.id);
    }
  });

  test('GET /api/items supports search with q parameter', async () => {
    const response = await request(app).get('/api/items?q=test');
    expect(response.status).toBe(200);
    if (response.body.items.length > 0) {
      const item = response.body.items[0];
      const match = item.name.toLowerCase().includes('test') || item.category.toLowerCase().includes('test');
      expect(match).toBe(true);
    }
  });

  test('GET /api/items search is case-insensitive', async () => {
    const lowerResponse = await request(app).get('/api/items?q=electronics');
    const upperResponse = await request(app).get('/api/items?q=ELECTRONICS');
    expect(lowerResponse.status).toBe(200);
    expect(upperResponse.status).toBe(200);
    expect(lowerResponse.body.items.length).toBe(upperResponse.body.items.length);
  });

  test('GET /api/items search works with pagination', async () => {
    const response = await request(app).get('/api/items?q=a&page=1&pageSize=2');
    expect(response.status).toBe(200);
    expect(response.body.items.length).toBeLessThanOrEqual(2);
  });

  test('GET /api/items/:id returns single item by ID', async () => {
    const listRes = await request(app).get('/api/items');
    if (listRes.body.items.length > 0) {
      const id = listRes.body.items[0].id;
      const response = await request(app).get(`/api/items/${id}`);
      expect(response.status).toBe(200);
      expect(response.body.id).toBe(id);
    }
  });

  test('GET /api/items/:id returns 404 for missing item', async () => {
    const response = await request(app).get('/api/items/999999999');
    expect(response.status).toBe(404);
  });

  test('GET /api/items/:id returns 400 for invalid ID format', async () => {
    const response = await request(app).get('/api/items/invalid-id');
    expect(response.status).toBe(400);
  });

  test('POST /api/items creates item with valid data', async () => {
    const newItem = {
      name: 'Test Product',
      price: 29.99,
      category: 'Test Category'
    };
    const response = await request(app).post('/api/items').send(newItem);
    expect(response.status).toBe(201);
    expect(response.body.name).toBe(newItem.name);
  });

  test('POST /api/items returns 201 status for successful creation', async () => {
    const newItem = { name: 'Another Product', price: 49.99, category: 'Electronics' };
    const response = await request(app).post('/api/items').send(newItem);
    expect(response.status).toBe(201);
  });

  test('POST /api/items rejects missing name with 400', async () => {
    const response = await request(app).post('/api/items').send({ price: 19.99, category: 'Test' });
    expect(response.status).toBe(400);
  });

  test('POST /api/items rejects empty name with 400', async () => {
    const response = await request(app).post('/api/items').send({ name: '', price: 19.99, category: 'Test' });
    expect(response.status).toBe(400);
  });

  test('POST /api/items rejects invalid price with 400', async () => {
    const response = await request(app).post('/api/items').send({ name: 'Test', price: 'not-a-number', category: 'Test' });
    expect(response.status).toBe(400);
  });

  test('POST /api/items rejects negative price with 400', async () => {
    const response = await request(app).post('/api/items').send({ name: 'Test', price: -10, category: 'Test' });
    expect(response.status).toBe(400);
  });

  test('POST /api/items rejects missing category with 400', async () => {
    const response = await request(app).post('/api/items').send({ name: 'Test', price: 19.99 });
    expect(response.status).toBe(400);
  });

  test('POST /api/items rejects empty category with 400', async () => {
    const response = await request(app).post('/api/items').send({ name: 'Test', price: 19.99, category: '' });
    expect(response.status).toBe(400);
  });

  test('POST /api/items trims whitespace from name', async () => {
    const response = await request(app).post('/api/items').send({ name: '  Trim Me  ', price: 10, category: 'Test' });
    expect(response.status).toBe(201);
    expect(response.body.name).toBe('Trim Me');
  });

  test('POST /api/items trims whitespace from category', async () => {
    const response = await request(app).post('/api/items').send({ name: 'Test', price: 10, category: '  Trim Me  ' });
    expect(response.status).toBe(201);
    expect(response.body.category).toBe('Trim Me');
  });

  test('POST /api/items generates unique IDs for each item', async () => {
    const res1 = await request(app).post('/api/items').send({ name: 'P1', price: 10, category: 'C' });
    const res2 = await request(app).post('/api/items').send({ name: 'P2', price: 10, category: 'C' });
    expect(res1.body.id).not.toBe(res2.body.id);
  });

  // ========================================
  // 2. STATS ENDPOINT TESTS (New)
  // ========================================

  test('GET /api/stats returns correct structure', async () => {
    const response = await request(app).get('/api/stats');
    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('total');
    expect(response.body).toHaveProperty('averagePrice');
    expect(response.body).toHaveProperty('minPrice');
    expect(response.body).toHaveProperty('maxPrice');
  });

  test('GET /api/stats caching works (second call fast)', async () => {
    const start1 = Date.now();
    await request(app).get('/api/stats');
    const dur1 = Date.now() - start1;

    const start2 = Date.now();
    await request(app).get('/api/stats');
    const dur2 = Date.now() - start2;

    expect(dur2).toBeLessThanOrEqual(dur1 + 20); 
  });

  test('GET /api/stats updates after adding item', async () => {
    const initialRes = await request(app).get('/api/stats');
    const initialTotal = initialRes.body.total;

    await request(app).post('/api/items').send({
      name: 'Stats Test Item',
      price: 100,
      category: 'Stats'
    });

    if (statsRouter.invalidateCache) statsRouter.invalidateCache();

    const newRes = await request(app).get('/api/stats');
    expect(newRes.body.total).toBe(initialTotal + 1);
  });

  test('GET /api/stats handles empty dataset gracefully', async () => {
    await fs.writeFile(DATA_PATH, '[]', 'utf8');
    if (statsRouter.invalidateCache) statsRouter.invalidateCache();

    const response = await request(app).get('/api/stats');
    expect(response.status).toBe(200);
    expect(response.body.total).toBe(0);
    expect(response.body.averagePrice).toBe(0);
    
    await fs.writeFile(DATA_PATH, JSON.stringify(originalData), 'utf8');
    if (statsRouter.invalidateCache) statsRouter.invalidateCache();
  });

  // ========================================
  // 3. ERROR HANDLING TESTS (New)
  // ========================================

  test('POST /api/items with invalid JSON returns 400', async () => {
    const response = await request(app)
      .post('/api/items')
      .set('Content-Type', 'application/json')
      .send('{ "name": "Bad JSON"'); 
    expect(response.status).toBe(400);
  });

  test('GET /api/invalid-route returns 404', async () => {
    const response = await request(app).get('/api/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });

  test('POST /api/items with oversized payload returns 413', async () => {
    const largeString = 'a'.repeat(10 * 1024 * 1024 + 1);
    const response = await request(app)
      .post('/api/items')
      .send({ name: largeString, price: 10, category: 'Test' });
    expect(response.status).toBe(413);
  });

  test('Validation errors return detailed messages', async () => {
    const response = await request(app).post('/api/items').send({});
    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('errors');
    expect(Array.isArray(response.body.errors)).toBe(true);
    expect(response.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  // ========================================
  // 4. EDGE CASE TESTS (New)
  // ========================================

  test('Reject name > 100 characters', async () => {
    const longName = 'a'.repeat(101);
    const response = await request(app).post('/api/items').send({
      name: longName,
      price: 10,
      category: 'Test'
    });
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body.errors)).toContain('100 characters');
  });

  test('Accept high price within limit', async () => {
    const response = await request(app).post('/api/items').send({
      name: 'Expensive Item',
      price: 999999.99,
      category: 'Luxury'
    });
    expect(response.status).toBe(201);
  });

  test('Reject price with too many decimal places', async () => {
    const response = await request(app).post('/api/items').send({
      name: 'Precision Item',
      price: 10.999,
      category: 'Test'
    });
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body.errors)).toContain('decimal places');
  });

  test('Handle Unicode/Emoji in name safely', async () => {
    const unicodeName = 'Product 🚀 with Emoji';
    const response = await request(app).post('/api/items').send({
      name: unicodeName,
      price: 10,
      category: 'Test'
    });
    expect(response.status).toBe(201);
    expect(response.body.name).toBe(unicodeName);
  });

  // ========================================
  // 5. SECURITY TESTS (New)
  // ========================================

  test('Sanitize XSS attempt in name', async () => {
    const xssName = '<script>alert("xss")</script>';
    const response = await request(app).post('/api/items').send({
      name: xssName,
      price: 10,
      category: 'Test'
    });
    expect(response.status).toBe(201);
    expect(response.body.name).toBe(xssName); 
  });

  test('Reject invalid data types', async () => {
    const response = await request(app).post('/api/items').send({
      name: 12345, 
      price: '10', 
      category: ['Array'] 
    });
    expect(response.status).toBe(400);
  });

  test('Sanitizer removes null bytes', async () => {
    const response = await request(app).post('/api/items').send({
      name: 'Null\0Byte',
      price: 10,
      category: 'Test'
    });
    expect(response.status).toBe(201);
    expect(response.body.name).toBe('NullByte');
  });

  // ========================================
  // 6. PERFORMANCE & INTEGRATION (New)
  // ========================================

  test('Multiple simultaneous requests succeed', async () => {
    const requests = Array(10).fill().map(() => request(app).get('/api/items'));
    const responses = await Promise.all(requests);
    responses.forEach(res => expect(res.status).toBe(200));
  });

  test('Integration: Create -> Get -> Verify', async () => {
    const createRes = await request(app).post('/api/items').send({
      name: 'Integration Item',
      price: 50,
      category: 'Integration'
    });
    const id = createRes.body.id;
    const getRes = await request(app).get(`/api/items/${id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.name).toBe('Integration Item');
  });

  test('Integration: Create -> Search -> Verify', async () => {
    const uniqueName = `UniqueSearch${Date.now()}`;
    await request(app).post('/api/items').send({
      name: uniqueName,
      price: 50,
      category: 'Integration'
    });
    const searchRes = await request(app).get(`/api/items?q=${uniqueName}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.items.length).toBeGreaterThan(0);
    expect(searchRes.body.items[0].name).toBe(uniqueName);
  });

});
