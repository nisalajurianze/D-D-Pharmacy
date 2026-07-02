import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    audience: { type: String, enum: ["Customer", "Admin", "Staff", "All"] },
    type: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    link: {
      type: String,
      maxlength: 500,
      validate: {
        validator: isSafeNavigationLink,
        message: "Notification link must use an internal path or https://"
      }
    },
    relatedModel: { type: String, trim: true, maxlength: 80 },
    relatedId: mongoose.Schema.Types.ObjectId,
    readAt: Date,
    emailSentAt: Date
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ audience: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });

export const Notification = mongoose.model("Notification", notificationSchema);

function isSafeNavigationLink(value) {
  return !value || value.startsWith("/") || value.startsWith("https://") || isLocalDevelopmentLink(value);
}

function isLocalDevelopmentLink(value) {
  return /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/.test(value);
}
