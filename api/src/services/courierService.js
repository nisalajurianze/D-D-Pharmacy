import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

export function assertCourierConfigured() {
  if (!env.COURIER_PROVIDER || !env.COURIER_API_URL || !env.COURIER_API_KEY) {
    throw new ApiError(503, "Courier dispatch is not configured");
  }
}

export async function dispatchCourierOrder(order) {
  assertCourierConfigured();
  if (order.fulfillmentMethod !== "Delivery") throw new ApiError(400, "Only delivery orders can be dispatched to a courier");
  if (["Cancelled", "Completed"].includes(order.status)) throw new ApiError(400, "This order cannot be dispatched");
  if (order.courier?.dispatchId) return order;

  const data = await courierRequest("/dispatches", {
    method: "POST",
    body: {
      reference: order.orderNumber,
      recipient: order.customerSnapshot,
      delivery: order.delivery,
      branch: order.branch,
      items: order.items.map((item) => ({ name: item.name, quantity: item.quantity }))
    }
  });
  applyCourierSnapshot(order, data, { dispatchedAt: new Date() });
  await order.save();
  return order;
}

export async function refreshCourierOrder(order) {
  assertCourierConfigured();
  if (!order.courier?.dispatchId) throw new ApiError(400, "Dispatch the order before refreshing courier tracking");
  const data = await courierRequest(`/dispatches/${encodeURIComponent(order.courier.dispatchId)}`);
  applyCourierSnapshot(order, data, { refreshedAt: new Date() });
  await order.save();
  return order;
}

function applyCourierSnapshot(order, data, timestamps) {
  const dispatchId = boundedText(data.id || data.dispatchId, 300);
  if (!dispatchId) throw new ApiError(502, "Courier provider response did not include a dispatch ID");
  const status = boundedText(data.status || "Dispatch Requested", 120);
  order.courier = {
    ...order.courier?.toObject?.(),
    provider: env.COURIER_PROVIDER,
    dispatchId,
    trackingNumber: boundedText(data.trackingNumber, 160),
    trackingUrl: safeTrackingUrl(data.trackingUrl),
    status,
    ...timestamps,
    timeline: [
      ...(order.courier?.timeline || []),
      { status, note: boundedText(data.note, 500), occurredAt: new Date(data.occurredAt || Date.now()) }
    ].slice(-200)
  };
}

async function courierRequest(path, { method = "GET", body } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${env.COURIER_API_URL.replace(/\/$/, "")}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.COURIER_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(502, boundedText(data.message, 500) || "Courier provider rejected the request");
    return data;
  } catch (error) {
    if (error.name === "AbortError") throw new ApiError(504, "Courier provider timed out");
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "Courier provider request failed");
  } finally {
    clearTimeout(timeout);
  }
}

function boundedText(value, maxLength) {
  return value === undefined || value === null ? undefined : String(value).trim().slice(0, maxLength);
}

function safeTrackingUrl(value) {
  const url = boundedText(value, 1000);
  if (!url) return undefined;
  if (!url.startsWith("/") && !url.startsWith("https://")) throw new ApiError(502, "Courier provider returned an unsafe tracking URL");
  return url;
}
