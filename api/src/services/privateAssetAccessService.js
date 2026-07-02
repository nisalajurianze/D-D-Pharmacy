import crypto from "node:crypto";
import { Readable } from "node:stream";
import { env } from "../config/env.js";
import { UploadAsset } from "../models/UploadAsset.js";
import { ApiError } from "../utils/ApiError.js";

const privatePurposes = new Set(["prescription", "payment_receipt", "complaint_attachment", "chat_attachment", "review_photo"]);
const accessTtlSeconds = 5 * 60;

export function rewritePrivateAssetLinks(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const serialized = JSON.parse(JSON.stringify(payload));
  walk(serialized);
  return serialized;
}

export async function streamPrivateAsset(req, res) {
  const publicId = String(req.params.publicId || "");
  const expiresAt = Number(req.query.expires);
  const token = String(req.query.token || "");
  if (!publicId || !Number.isInteger(expiresAt) || !token || expiresAt < Math.floor(Date.now() / 1000)) {
    throw new ApiError(403, "Private asset link has expired");
  }
  if (!safeEqual(token, sign(publicId, expiresAt))) throw new ApiError(403, "Private asset link is invalid");

  const asset = await UploadAsset.findOne({ publicId, access: "private" }).lean();
  if (!asset) throw new ApiError(404, "Private asset not found");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  let upstream;
  try {
    upstream = await fetch(asset.secureUrl || asset.url, { signal: controller.signal });
  } catch {
    throw new ApiError(503, "Private asset is temporarily unavailable");
  } finally {
    clearTimeout(timeout);
  }
  if (!upstream.ok || !upstream.body) throw new ApiError(502, "Private asset could not be loaded");

  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Content-Type", upstream.headers.get("content-type") || contentTypeFor(asset.format));
  if (asset.bytes) res.setHeader("Content-Length", String(asset.bytes));
  Readable.fromWeb(upstream.body).pipe(res);
}

function walk(value) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach(walk);
    return;
  }
  if (value.publicId && value.url && isPrivatePublicId(value.publicId, value.access)) {
    const url = privateProxyUrl(value.publicId);
    value.url = url;
    if (value.secureUrl) value.secureUrl = url;
  }
  Object.values(value).forEach(walk);
}

function isPrivatePublicId(publicId, access) {
  if (access === "private") return true;
  const match = String(publicId).match(/^premium-pharmacy\/([^/]+)\//);
  return Boolean(match && privatePurposes.has(match[1]));
}

function privateProxyUrl(publicId) {
  const expiresAt = Math.floor(Date.now() / 1000) + accessTtlSeconds;
  const token = sign(publicId, expiresAt);
  return `${apiPublicUrl()}/api/uploads/private/${encodeURIComponent(publicId)}?expires=${expiresAt}&token=${encodeURIComponent(token)}`;
}

function sign(publicId, expiresAt) {
  return crypto.createHmac("sha256", env.JWT_SECRET).update(`${publicId}:${expiresAt}`).digest("base64url");
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function apiPublicUrl() {
  return (env.API_PUBLIC_URL || `http://localhost:${env.PORT}`).replace(/\/$/, "");
}

function contentTypeFor(format) {
  if (format === "pdf") return "application/pdf";
  if (format === "png") return "image/png";
  if (format === "webp") return "image/webp";
  return "image/jpeg";
}
