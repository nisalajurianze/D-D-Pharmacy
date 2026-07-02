import cors from "cors";
import helmet from "helmet";
import mongoSanitize from "express-mongo-sanitize";
import rateLimit from "express-rate-limit";
import { allowedOrigins, env } from "../config/env.js";

export const helmetMiddleware = helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://challenges.cloudflare.com"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https://res.cloudinary.com", "https://*.googleusercontent.com"],
      connectSrc: ["'self'", ...allowedOrigins],
      fontSrc: ["'self'"],
      frameSrc: ["'self'", "https://challenges.cloudflare.com"],
      mediaSrc: ["'self'", "https://res.cloudinary.com"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: env.NODE_ENV === "production" ? [] : null
    }
  },
  strictTransportSecurity:
    env.NODE_ENV === "production"
      ? {
          maxAge: 63072000, // 2 years
          includeSubDomains: true,
          preload: true
        }
      : false,
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  dnsPrefetchControl: { allow: false }
});

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    console.warn(`[CORS Blocked] Origin: ${origin}. Allowed Origins:`, allowedOrigins);
    return callback(new Error("Origin not allowed by CORS"));
  },
  credentials: true
});

export const sanitizeMiddleware = mongoSanitize({
  replaceWith: "_"
});

export function stateChangingOriginGuard(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const origin = req.get("origin");
  const referer = req.get("referer");
  let requestOrigin = origin;

  if (!requestOrigin && referer) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      requestOrigin = "";
    }
  }

  if (!requestOrigin) return next();

  const normalizedOrigin = requestOrigin.replace(/\/$/, "");
  if (allowedOrigins.includes(normalizedOrigin)) return next();

  return res.status(403).json({
    success: false,
    message: "Request origin is not allowed"
  });
}

export const publicRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === "production" ? 250 : 5000,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

export const orderRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: env.NODE_ENV === "production" ? 20 : 500,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many orders placed. Please wait a few minutes and try again." }
});

export const prescriptionRateLimiter = rateLimit({
  windowMs: 30 * 60 * 1000,
  limit: env.NODE_ENV === "production" ? 5 : 500,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Prescription upload limit reached. Please try again later or contact the pharmacy directly." }
});

export const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === "production" ? 40 : 500,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Upload limit reached. Please wait before sending more files." }
});

export const messageRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: env.NODE_ENV === "production" ? 30 : 500,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many messages sent. Please slow down and try again in a moment." }
});

export const sensitiveRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === "production" ? 25 : 200,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Please try again later." }
});
