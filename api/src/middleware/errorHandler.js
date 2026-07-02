import { env } from "../config/env.js";

export function notFound(req, _res, next) {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

export function errorHandler(error, _req, res, _next) {
  const statusCode = resolveStatusCode(error);
  const isProduction = env.NODE_ENV === "production";
  const message = publicErrorMessage(error, statusCode, isProduction);

  res.status(statusCode).json({
    success: false,
    message,
    details: isProduction ? undefined : error.details,
    stack: isProduction ? undefined : error.stack
  });
}

function resolveStatusCode(error) {
  if (error.statusCode) return error.statusCode;
  if (error.name === "CastError" || error.name === "ValidationError") return 400;
  if (error.code === 11000) return 409;
  return 500;
}

function publicErrorMessage(error, statusCode, isProduction) {
  if (statusCode === 400 && error.name === "CastError") return "Invalid identifier";
  if (statusCode === 409 && error.code === 11000) return "A record with those unique details already exists";
  if (statusCode === 500 && isProduction) return "Internal server error";
  return error.message;
}
