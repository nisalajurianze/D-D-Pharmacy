import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

const oauthUrl = "https://oauth2.googleapis.com/token";
const messagingScope = "https://www.googleapis.com/auth/firebase.messaging";
let cachedAccessToken = "";
let cachedAccessTokenExpiresAt = 0;
let cachedAccessTokenSubject = "";

export function isFcmConfigured() {
  return Boolean(env.FCM_PROJECT_ID && env.FCM_CLIENT_EMAIL && env.FCM_PRIVATE_KEY);
}

export function assertFcmConfigured() {
  if (!isFcmConfigured()) {
    throw new ApiError(503, "FCM native push is not configured");
  }
}

export async function sendFcmNotification({ token, title, body, link = "/" }) {
  assertFcmConfigured();
  const accessToken = await getAccessToken();
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(env.FCM_PROJECT_ID)}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: {
          token,
          notification: {
            title: title || "Premium Pharmacy",
            body: body || ""
          },
          data: { link: safeAppLink(link) },
          android: {
            priority: "high",
            notification: {
              channel_id: "pharmacy-updates",
              sound: "default"
            }
          }
        }
      }),
      signal: AbortSignal.timeout(15_000)
    }
  );
  if (response.ok) return { delivered: true, invalidToken: false };

  const payload = await response.json().catch(() => ({}));
  const status = payload?.error?.status || "";
  const detailCode = payload?.error?.details?.find((detail) => detail?.errorCode)?.errorCode || "";
  const invalidToken = status === "NOT_FOUND" || detailCode === "UNREGISTERED";
  if (invalidToken) return { delivered: false, invalidToken: true };
  throw new Error(`FCM delivery failed with ${response.status}${status ? ` (${status})` : ""}`);
}

async function getAccessToken() {
  const subject = `${env.FCM_PROJECT_ID}:${env.FCM_CLIENT_EMAIL}`;
  if (cachedAccessToken && cachedAccessTokenSubject === subject && cachedAccessTokenExpiresAt > Date.now() + 60_000) return cachedAccessToken;
  const assertion = jwt.sign(
    { scope: messagingScope },
    normalizePrivateKey(env.FCM_PRIVATE_KEY),
    {
      algorithm: "RS256",
      issuer: env.FCM_CLIENT_EMAIL,
      audience: oauthUrl,
      expiresIn: "1h"
    }
  );
  const response = await fetch(oauthUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    }),
    signal: AbortSignal.timeout(15_000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error(`FCM OAuth exchange failed with ${response.status}`);
  }
  cachedAccessToken = payload.access_token;
  cachedAccessTokenExpiresAt = Date.now() + Number(payload.expires_in || 3600) * 1000;
  cachedAccessTokenSubject = subject;
  return cachedAccessToken;
}

function normalizePrivateKey(value) {
  return String(value || "").replace(/\\n/g, "\n");
}

function safeAppLink(value) {
  const link = String(value || "").trim();
  return link.startsWith("/") || link.startsWith("https://") ? link : "/";
}
