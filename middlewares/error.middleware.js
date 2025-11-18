const errorMiddleware = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  // Log the error for debugging
  console.error(`[Error] ${statusCode}: ${message}\n${err.stack}`);

  // Send a consistent JSON error response
  res.status(statusCode).json({
    success: false,
    error: message,
  });
};

export default errorMiddleware;