const express = require('express');
const path = require('path');
const morgan = require('morgan');
const itemsRouter = require('./routes/items');
const statsRouter = require('./routes/stats');
const cors = require('cors');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const { sanitizer } = require('./middleware/sanitizer');

const app = express();
const port = process.env.PORT || 3001;

// Security Middleware
app.use((req, res, next) => {
  // Security Headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  
  // URL Length Check (8KB limit)
  if (req.url.length > 8192) {
    return res.status(414).json({ error: 'URI Too Long', status: 414 });
  }

  // Rate Limiting Headers (Preparation)
  // TODO: Implement actual rate limiting with Redis for production
  // Current strategy: Placeholder headers to indicate future limits
  res.setHeader('X-RateLimit-Limit', '100');
  res.setHeader('X-RateLimit-Remaining', '99'); // Static for now

  next();
});

app.use(cors({ origin: 'http://localhost:3000' }));

// Body Parsing with Size Limits
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Input Sanitization
app.use(sanitizer);

// Logging
app.use(morgan('dev'));

// Routes
app.use('/api/items', itemsRouter);
app.use('/api/stats', statsRouter);

// Not Found
app.use('*', notFound);

// Global error handling middleware (must be after all routes and notFound)
app.use(errorHandler);

app.listen(port, () => console.log('Backend running on http://localhost:' + port));