import { env } from "../config/env.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

export const verifyTurnstile = asyncHandler(async (req, _res, next) => {
  if (!env.TURNSTILE_SECRET_KEY) {
    if (req.body) delete req.body.turnstileToken;
    return next();
  }
  const token = req.body?.turnstileToken;
  if (!token) throw new ApiError(400, "Complete the security check and try again");

  const body = new URLSearchParams({
    secret: env.TURNSTILE_SECRET_KEY,
    response: token,
    remoteip: req.ip || ""
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  let response;
  try {
    response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: controller.signal
    });
  } catch {
    throw new ApiError(503, "Security verification is temporarily unavailable. Please try again.");
  } finally {
    clearTimeout(timeout);
  }
  const result = await response.json().catch(() => ({}));
  if (!result.success) throw new ApiError(403, "Security check failed. Please try again.");
  delete req.body.turnstileToken;
  return next();
});
