import { env } from "../config/env.js";

export async function sendSms({ to, body }) {
  if (!to || !body) return { sent: false, reason: "missing_recipient_or_body" };
  if (env.SMS_PROVIDER !== "twilio") return { sent: false, reason: "sms_provider_not_configured" };
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.SMS_FROM) {
    return { sent: false, reason: "twilio_credentials_missing" };
  }

  const credentials = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64");
  const payload = new URLSearchParams({
    To: to,
    From: env.SMS_FROM,
    Body: body
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  let response;
  try {
    response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: payload,
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw new Error("SMS provider timed out");
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "SMS provider rejected the message");
  }
  return { sent: true, provider: "twilio", id: data.sid };
}
