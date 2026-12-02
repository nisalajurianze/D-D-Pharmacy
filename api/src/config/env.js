import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const normalizedEnv = {
  ...process.env,
  MONGODB_URI: process.env.MONGODB_URI || process.env.MONGO_URI,
  JWT_SECRET: process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || process.env.JWT_ACCESS_EXPIRES,
  EMAIL_FROM:
    process.env.EMAIL_FROM ||
    (process.env.EMAIL_FROM_NAME && process.env.SMTP_USER
      ? `${process.env.EMAIL_FROM_NAME} <${process.env.SMTP_USER}>`
      : undefined)
};

const booleanEnv = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const normalized = value.trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off", ""].includes(normalized)) return false;
  return value;
}, z.boolean());
const tokenDurationEnv = z.string().regex(/^\d+(?:ms|s|m|h|d)$/i, "Use a duration such as 15m, 12h, or 30d");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(5000),
  API_PUBLIC_URL: z.string().url().optional(),
  MONGODB_URI: z.string().min(1),
  LOCAL_MONGODB_URI: z.string().optional().default("mongodb://127.0.0.1:27017/pharmacy"),
  JWT_SECRET: z.string().min(64, "JWT_SECRET must be at least 64 characters — use a cryptographically random string"),
  JWT_EXPIRES_IN: tokenDurationEnv.default("15m"),
  JWT_REFRESH_SECRET: z.string().optional().default(""),
  JWT_REFRESH_EXPIRES: tokenDurationEnv.optional().default("30d"),
  JWT_EMAIL_SECRET: z.string().optional().default(""),
  COOKIE_SECRET: z.string().min(24).optional(),
  COOKIE_DOMAIN: z.string().optional().default(""),
  STORE_CLIENT_URL: z.string().url(),
  ADMIN_CLIENT_URL: z.string().url(),
  CORS_EXTRA_ORIGINS: z.string().optional().default(""),
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1).default("Premium Pharmacy <noreply@example.com>"),
  EMAIL_FROM_NAME: z.string().optional().default("Premium Pharmacy"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  REDIS_URL: z.string().optional().default(""),
  LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).optional().default("info"),
  LOG_FILE_ENABLED: booleanEnv.optional().default(false),
  LOG_FILE_DIR: z.string().optional().default("logs"),
  LOG_FILE_MAX_SIZE: z.string().optional().default("10m"),
  LOG_FILE_MAX_FILES: z.string().optional().default("7d"),
  PAYMENT_GATEWAY_PUBLIC_KEY: z.string().optional().default(""),
  PAYMENT_GATEWAY_SECRET_KEY: z.string().optional().default(""),
  PAYMENT_GATEWAY_WEBHOOK_SECRET: z.string().optional().default(""),
  SMS_PROVIDER: z.enum(["", "twilio"]).optional().default(""),
  SMS_FROM: z.string().optional().default(""),
  TWILIO_ACCOUNT_SID: z.string().optional().default(""),
  TWILIO_AUTH_TOKEN: z.string().optional().default(""),
  COURIER_PROVIDER: z.enum(["", "generic"]).optional().default(""),
  COURIER_API_URL: z.union([z.literal(""), z.string().url()]).optional().default(""),
  COURIER_API_KEY: z.string().optional().default(""),
  BACKUP_PROVIDER: z.enum(["", "presigned-http"]).optional().default(""),
  BACKUP_PRESIGN_URL: z.union([z.literal(""), z.string().url()]).optional().default(""),
  BACKUP_API_KEY: z.string().optional().default(""),
  BACKUP_ENCRYPTION_KEY: z.string().optional().default(""),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).optional().default(30),
  BACKUP_MAX_ARCHIVE_MB: z.coerce.number().int().min(1).max(2048).optional().default(512),
  INVOICE_VERIFY_BASE_URL: z.string().url().optional(),
  MAX_UPLOAD_MB: z.coerce.number().min(1).max(20).default(8),
  FREE_SHIPPING_THRESHOLD: z.coerce.number().min(0).optional(),
  LOW_STOCK_THRESHOLD: z.coerce.number().min(0).optional(),
  VAPID_SUBJECT: z.string().optional().default("mailto:support@premiumpharmacy.com"),
  VAPID_PUBLIC_KEY: z.string().optional().default(""),
  VAPID_PRIVATE_KEY: z.string().optional().default(""),
  FCM_PROJECT_ID: z.string().optional().default(""),
  FCM_CLIENT_EMAIL: z.string().optional().default(""),
  FCM_PRIVATE_KEY: z.string().optional().default(""),
  TURNSTILE_SITE_KEY: z.string().optional().default(""),
  TURNSTILE_SECRET_KEY: z.string().optional().default(""),
  CLAMD_HOST: z.string().optional().default("127.0.0.1"),
  CLAMD_PORT: z.coerce.number().optional().default(3310)
}).superRefine((value, ctx) => {
  if (value.NODE_ENV === "production") {
    if (!value.JWT_REFRESH_SECRET || value.JWT_REFRESH_SECRET.length < 64) {
      ctx.addIssue({ code: "custom", path: ["JWT_REFRESH_SECRET"], message: "JWT_REFRESH_SECRET must be at least 64 characters in production" });
    }
    if (value.JWT_REFRESH_SECRET === value.JWT_SECRET) {
      ctx.addIssue({ code: "custom", path: ["JWT_REFRESH_SECRET"], message: "JWT_REFRESH_SECRET must be different from JWT_SECRET" });
    }
    if (!value.COOKIE_SECRET || value.COOKIE_SECRET.length < 64) {
      ctx.addIssue({ code: "custom", path: ["COOKIE_SECRET"], message: "COOKIE_SECRET must be at least 64 characters in production" });
    }
    if (!value.INVOICE_VERIFY_BASE_URL) {
      ctx.addIssue({ code: "custom", path: ["INVOICE_VERIFY_BASE_URL"], message: "INVOICE_VERIFY_BASE_URL is required in production" });
    }
    if (!value.API_PUBLIC_URL) {
      ctx.addIssue({ code: "custom", path: ["API_PUBLIC_URL"], message: "API_PUBLIC_URL is required in production" });
    }
  }

  const gatewayValues = [
    value.PAYMENT_GATEWAY_PUBLIC_KEY,
    value.PAYMENT_GATEWAY_SECRET_KEY,
    value.PAYMENT_GATEWAY_WEBHOOK_SECRET
  ];
  if (gatewayValues.some(Boolean) && !gatewayValues.every(Boolean)) {
    ctx.addIssue({ code: "custom", path: ["PAYMENT_GATEWAY_SECRET_KEY"], message: "Configure all payment gateway keys together or leave all of them blank" });
  }
  if (value.COURIER_PROVIDER && (!value.COURIER_API_URL || !value.COURIER_API_KEY)) {
    ctx.addIssue({ code: "custom", path: ["COURIER_API_KEY"], message: "Configure courier API URL and key together when enabling a courier provider" });
  }
  if (value.BACKUP_PROVIDER && (!value.BACKUP_PRESIGN_URL || !value.BACKUP_API_KEY || !/^[a-f0-9]{64}$/i.test(value.BACKUP_ENCRYPTION_KEY))) {
    ctx.addIssue({ code: "custom", path: ["BACKUP_ENCRYPTION_KEY"], message: "Configure backup presign URL, API key, and a 64-character hexadecimal encryption key together" });
  }
  const fcmValues = [value.FCM_PROJECT_ID, value.FCM_CLIENT_EMAIL, value.FCM_PRIVATE_KEY];
  if (fcmValues.some(Boolean) && !fcmValues.every(Boolean)) {
    ctx.addIssue({ code: "custom", path: ["FCM_PRIVATE_KEY"], message: "Configure all FCM service-account values together or leave all of them blank" });
  }
  if (Boolean(value.TURNSTILE_SITE_KEY) !== Boolean(value.TURNSTILE_SECRET_KEY)) {
    ctx.addIssue({ code: "custom", path: ["TURNSTILE_SITE_KEY"], message: "Configure Turnstile site and secret keys together or leave both blank" });
  }
  if (value.SMS_PROVIDER === "twilio" && (!value.SMS_FROM || !value.TWILIO_ACCOUNT_SID || !value.TWILIO_AUTH_TOKEN)) {
    ctx.addIssue({ code: "custom", path: ["TWILIO_ACCOUNT_SID"], message: "Configure SMS_FROM, TWILIO_ACCOUNT_SID, and TWILIO_AUTH_TOKEN when SMS_PROVIDER is twilio" });
  }
});

const parsed = envSchema.safeParse(normalizedEnv);

if (!parsed.success) {
  console.error("Invalid environment configuration");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const allowedOrigins = [
  env.STORE_CLIENT_URL,
  env.ADMIN_CLIENT_URL,
  ...env.CORS_EXTRA_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean)
].map((url) => url.replace(/\/$/, ""));
