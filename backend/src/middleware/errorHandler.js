const { logError } = require('../utils/logger');

// Base Error Class
class AppError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

// 400 Bad Request - Validation Errors
class ValidationError extends AppError {
  constructor(message, errors = []) {
    super(message || 'Validation Failed', 400);
    this.errors = errors;
  }
}

// 404 Not Found - Resource Missing
class NotFoundError extends AppError {
  constructor(message) {
    super(message || 'Resource Not Found', 404);
  }
}

// 401 Unauthorized - Authentication Failures
class UnauthorizedError extends AppError {
  constructor(message) {
    super(message || 'Unauthorized Access', 401);
  }
}

// 500 Internal Server Error - Unexpected Issues
class ServerError extends AppError {
  constructor(message) {
    super(message || 'Internal Server Error', 500);
  }
}

/**
 * 404 Not Found Middleware
 * Catches any requests that don't match existing routes
 */
const notFound = (req, res, next) => {
  const error = new NotFoundError(`Route not found - ${req.originalUrl}`);
  next(error);
};

/**
 * Global Error Handler Middleware
 * Catches all errors, formats response, and logs details
 */
const errorHandler = (err, req, res, next) => {
  // Default to 500 Server Error if status is not set
  const status = err.status || 500;
  const message = err.message || 'Something went wrong';
  const errors = err.errors || undefined;

  // Create error response object
  const errorResponse = {
    error: message,
    status: status,
    timestamp: new Date().toISOString(),
  };

  // Add validation details if present
  if (errors) {
    errorResponse.errors = errors;
  }

  // Log error details using logger utility
  logError(req, err);
  // In production, avoid exposing stack trace
  const response = {
    error: err.message,
    status: err.status || 500,
    timestamp: new Date().toISOString()
  };
  if (err.errors) response.errors = err.errors;
  res.status(response.status).json(response);
};

module.exports = {
  AppError,
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ServerError,
  notFound,
  errorHandler
};