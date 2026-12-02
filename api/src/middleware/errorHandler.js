import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

export function notFound(req, _res, next) {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);

  const statusCode = resolveStatusCode(error);
  const isProduction = env.NODE_ENV === "production";
  const message = publicErrorMessage(error, statusCode, isProduction);

  if (statusCode === 500) {
    logger.error("Uncaught server error during request execution", error);
  } else {
    logger.warn(`Request failed with status code ${statusCode}: ${error.message}`, {
      errorName: error.name
    });
  }

  return res.status(statusCode).json({
    success: false,
    message,
    details: isProduction ? undefined : error.details,
    stack: isProduction ? undefined : error.stack
  });
}

function resolveStatusCode(error) {
  if (error.statusCode) return error.statusCode;
  if (error.name === "MulterError") return error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  if (error.type === "entity.too.large") return 413;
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
