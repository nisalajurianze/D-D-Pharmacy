import mongoose from "mongoose";

const notificationTemplateSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    channel: { type: String, enum: ["email", "in_app", "both"], default: "both" },
    subject: { type: String, trim: true, maxlength: 300 },
    title: { type: String, trim: true, maxlength: 300 },
    body: { type: String, required: true, maxlength: 20_000 },
    variables: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      validate: { validator: (variables) => !variables || variables.length <= 50, message: "Notification templates cannot contain more than 50 variables" }
    },
    status: { type: String, enum: ["Active", "Draft"], default: "Active" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

notificationTemplateSchema.index({ status: 1, channel: 1, createdAt: -1 });
notificationTemplateSchema.index({ key: "text", subject: "text", body: "text" });

export const NotificationTemplate = mongoose.model("NotificationTemplate", notificationTemplateSchema);
