import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";
import { env } from "../config/env.js";

const context = new AsyncLocalStorage();

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

function getLogLevelPriority(level) {
  return LOG_LEVELS[level] !== undefined ? LOG_LEVELS[level] : 2; // Default info
}

const currentLevelPriority = getLogLevelPriority(env.LOG_LEVEL || "info");

function formatLog(level, message, meta = {}) {
  const ctx = context.getStore() || {};
  const timestamp = new Date().toISOString();

  // Extract Error details whether passed as first or second argument
  let logMessage = message;
  let errorMeta = {};
  let extraMeta = meta && typeof meta === "object" ? meta : {};

  if (message instanceof Error) {
    logMessage = message.message;
    errorMeta = {
      errorName: message.name,
      errorMessage: message.message,
      errorStack: message.stack
    };
  } else if (meta instanceof Error) {
    errorMeta = {
      errorName: meta.name,
      errorMessage: meta.message,
      errorStack: meta.stack
    };
    extraMeta = {};
  }

  const logObj = {
    timestamp,
    level,
    message: logMessage,
    requestId: ctx.requestId || undefined,
    userId: ctx.userId || undefined,
    ...errorMeta,
    ...extraMeta
  };

  if (env.NODE_ENV === "production") {
    return JSON.stringify(logObj);
  } else {
    const color = level === "error" ? "\x1b[31m" : level === "warn" ? "\x1b[33m" : level === "debug" ? "\x1b[36m" : "\x1b[32m";
    const reqStr = ctx.requestId ? ` [Req: ${ctx.requestId.slice(0, 8)}]` : "";
    const userStr = ctx.userId ? ` [User: ${ctx.userId}]` : "";
    const metaStr = Object.keys(extraMeta).length ? ` ${JSON.stringify(extraMeta)}` : "";
    const stackStr = errorMeta.errorStack ? `\n${errorMeta.errorStack}` : "";
    return `${timestamp} ${color}${level.toUpperCase()}\x1b[0m:${reqStr}${userStr} ${logMessage}${metaStr}${stackStr}`;
  }
}

function writeLog(level, message, meta) {
  const priority = getLogLevelPriority(level);
  if (priority > currentLevelPriority) return;

  const formatted = formatLog(level, message, meta);
  if (level === "error") {
    console.error(formatted);
  } else if (level === "warn") {
    console.warn(formatted);
  } else {
    console.log(formatted);
  }
}

export const logger = {
  error: (msg, meta) => writeLog("error", msg, meta),
  warn: (msg, meta) => writeLog("warn", msg, meta),
  info: (msg, meta) => writeLog("info", msg, meta),
  debug: (msg, meta) => writeLog("debug", msg, meta),
  runWithContext: (store, fn) => context.run(store, fn),
  getStore: () => context.getStore()
};

// Express Middleware for request correlation and context tracing
export function requestLogger(req, res, next) {
  const rawReqId = String(req.headers["x-request-id"] || "").trim();
  const requestId = /^[A-Za-z0-9_-]{8,128}$/.test(rawReqId) ? rawReqId : crypto.randomUUID();
  res.setHeader("x-request-id", requestId);

  const store = {
    requestId,
    get userId() {
      return req.user?._id?.toString();
    }
  };

  logger.runWithContext(store, () => {
    const startTime = Date.now();

    // Log request start
    logger.info(`Started ${req.method} ${req.originalUrl}`);

    res.on("finish", () => {
      const duration = Date.now() - startTime;
      logger.info(`Finished ${req.method} ${req.originalUrl} - ${res.statusCode} in ${duration}ms`, {
        method: req.method,
        url: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: duration
      });
    });

    next();
  });
}
