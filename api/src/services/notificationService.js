import { Notification } from "../models/Notification.js";
import { NotificationTemplate } from "../models/NotificationTemplate.js";
import { sendEmail } from "./emailService.js";
import { sendSms } from "./smsService.js";
import { broadcastNotification } from "../controllers/notificationController.js";
import { webpush } from "../config/webpush.js";
import { User } from "../models/User.js";
import { isFcmConfigured, sendFcmNotification } from "./fcmService.js";

export async function createNotification({
  recipient,
  audience,
  type,
  title,
  message,
  link,
  relatedModel,
  relatedId,
  email,
  phone
}) {
  const safeLink = notificationLink(link);
  const scopedAudience = recipient ? undefined : audience;
  if (!recipient && !scopedAudience) {
    throw new Error("Notification recipient or audience is required");
  }
  let recipientUser = null;
  if (recipient) {
    recipientUser = await User.findById(recipient).select("+nativePushTokens");
    if (!recipientUser) {
      return null;
    }
    const preferenceKey = preferenceKeyForType(type);
    if (preferenceKey && recipientUser?.notificationPreferences?.[preferenceKey] === false) {
      return null;
    }
  }

  const notification = await Notification.create({
    recipient,
    audience: scopedAudience,
    type,
    title,
    message,
    link: safeLink,
    relatedModel,
    relatedId
  });

  try {
    broadcastNotification(notification);
  } catch (err) {
    console.error("Failed to broadcast SSE notification:", err);
  }

  // --- Send Web Push Notifications ---
  if (recipient) {
    try {
      const user = recipientUser || await User.findById(recipient).select("+nativePushTokens");
      if (user && user.pushSubscriptions && user.pushSubscriptions.length > 0) {
        const payload = JSON.stringify({
          title: title || "Premium Pharmacy",
          body: message || "",
          icon: "/logo192.png",
          badge: "/badge.png",
          data: { url: safeLink || "/" }
        });

        const invalidEndpoints = [];
        const pushPromises = user.pushSubscriptions.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.keys.p256dh,
                  auth: sub.keys.auth
                }
              },
              payload
            );
          } catch (err) {
            // Check if subscription has expired or is invalid (HTTP 410 or 404)
            if (err.statusCode === 410 || err.statusCode === 404) {
              invalidEndpoints.push(sub.endpoint);
            } else {
              console.error("[Push Notification] Error sending to endpoint:", sub.endpoint, err.message);
            }
          }
        });

        await Promise.all(pushPromises);

        // Prune expired subscriptions if any
        if (invalidEndpoints.length > 0) {
          user.pushSubscriptions = user.pushSubscriptions.filter(
            (sub) => !invalidEndpoints.includes(sub.endpoint)
          );
          await user.save();
          console.log(`[Push Notification] Pruned ${invalidEndpoints.length} expired subscriptions for user ${user._id}`);
        }
      }
    } catch (err) {
      console.error("[Push Notification] Error processing push notifications:", err.message);
    }

    try {
      const user = recipientUser || await User.findById(recipient).select("+nativePushTokens");
      if (user?.nativePushTokens?.length && isFcmConfigured()) {
        const invalidTokens = [];
        await Promise.all(user.nativePushTokens.map(async ({ token }) => {
          try {
            const result = await sendFcmNotification({ token, title, body: message, link: safeLink || "/" });
            if (result.invalidToken) invalidTokens.push(token);
          } catch (err) {
            console.error("[FCM Notification] Delivery failed:", err.message);
          }
        }));
        if (invalidTokens.length) {
          user.nativePushTokens = user.nativePushTokens.filter(({ token }) => !invalidTokens.includes(token));
          await user.save();
        }
      }
    } catch (err) {
      console.error("[FCM Notification] Error processing native push notifications:", err.message);
    }
  }

  if (email) {
    const emailResponse = await sendEmail({
      to: email,
      subject: title,
      html: `<p>${escapeHtml(message)}</p>${safeLink ? `<p><a href="${escapeHtml(safeLink)}">View details</a></p>` : ""}`,
      text: `${message}${safeLink ? `\n${safeLink}` : ""}`
    });
    if (emailResponse) {
      notification.emailSentAt = new Date();
      await notification.save();
    }
  }

  if (phone) {
    try {
      await sendSms({ to: phone, body: `${title}: ${message}` });
    } catch (err) {
      console.error("[SMS] Failed to send notification SMS:", err.message);
    }
  }

  return notification;
}

function notificationLink(value) {
  const link = String(value || "").trim();
  return link.startsWith("/") || link.startsWith("https://") || isLocalDevelopmentLink(link) ? link : "";
}

function isLocalDevelopmentLink(value) {
  return /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/.test(value);
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function preferenceKeyForType(type = "") {
  const value = String(type).toLowerCase();
  if (/promo|promotion|offer|coupon|sale/.test(value)) return "promotions";
  if (/prescription|rx/.test(value)) return "prescription";
  if (/payment|receipt|invoice/.test(value)) return "payment";
  if (/order|delivery|pickup|dispatch/.test(value)) return "order";
  return null;
}

export async function renderTemplate(key, variables = {}) {
  const template = await NotificationTemplate.findOne({ key, status: "Active" });
  if (!template) return null;

  const replace = (value = "") =>
    value.replace(/\{\{(\w+)\}\}/g, (_, token) => variables[token] ?? "");

  return {
    subject: replace(template.subject || template.title || ""),
    title: replace(template.title || template.subject || ""),
    body: replace(template.body || "")
  };
}
