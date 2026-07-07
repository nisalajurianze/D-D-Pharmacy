import { env } from "../config/env.js";
import { resend } from "../config/resend.js";

export async function sendEmail({ to, subject, html, text, attachments }) {
  if (!to) return null;
  try {
    return await resend.emails.send({
      from: env.EMAIL_FROM,
      to,
      subject,
      html,
      text,
      attachments
    });
  } catch (error) {
    console.error(`Failed to send email to ${to}:`, error.message);
    return null;
  }
}
