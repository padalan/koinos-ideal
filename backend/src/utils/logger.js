// logger.js - simple error logging utility

const { v4: uuidv4 } = require('uuid');

/**
 * Generates a request ID if not present and logs error details.
 * @param {Object} req Express request object
 * @param {Error} err Error object
 */
function logError(req, err) {
  const requestId = req.id || uuidv4();
  // Attach ID to request for downstream use
  req.id = requestId;
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    requestId,
    method: req.method,
    path: req.originalUrl,
    errorType: err.name,
    message: err.message,
    status: err.status || 500,
    // Include stack only in development
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  };
  console.error(JSON.stringify(logEntry));
}

module.exports = { logError };
