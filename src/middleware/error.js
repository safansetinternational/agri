class ErrorResponse extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Enhanced error logging
  console.error('\n========== ERROR DETAILS ==========');
  console.error(`Timestamp: ${new Date().toISOString()}`);
  console.error(`Method: ${req.method}`);
  console.error(`URL: ${req.originalUrl}`);
  console.error(`Error Name: ${err.name}`);
  console.error(`Error Message: ${err.message}`);

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = 'Resource not found';
    error = new ErrorResponse(message, 404);
    console.error(`CastError - Field: ${err.path}, Value: ${err.value}`);
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const message = 'Duplicate field value entered';
    error = new ErrorResponse(message, 400);
    const field = Object.keys(err.keyPattern || {}).join(', ');
    console.error(`Duplicate Key Error - Field(s): ${field}`);
    console.error(`Duplicate Value: ${JSON.stringify(err.keyValue)}`);
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message);
    error = new ErrorResponse(message, 400);
    console.error('Validation Errors:');
    Object.entries(err.errors).forEach(([field, value]) => {
      console.error(`  - ${field}: ${value.message}`);
      if (value.kind) console.error(`    Kind: ${value.kind}`);
      if (value.value !== undefined) console.error(`    Value: ${JSON.stringify(value.value)}`);
    });
  }

  // Log request body for debugging (exclude sensitive fields)
  if (req.body && Object.keys(req.body).length > 0) {
    const sanitizedBody = { ...req.body };
    delete sanitizedBody.password;
    delete sanitizedBody.token;
    console.error(`Request Body: ${JSON.stringify(sanitizedBody, null, 2)}`);
  }

  // Log stack trace in development
  if (process.env.NODE_ENV === 'development') {
    console.error('Stack Trace:');
    console.error(err.stack);
  }

  console.error('===================================\n');

  res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || 'Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

module.exports = { ErrorResponse, errorHandler };
