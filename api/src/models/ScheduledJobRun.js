import mongoose from "mongoose";

const scheduledJobRunSchema = new mongoose.Schema(
  {
    _id: { type: String, trim: true, maxlength: 300 },
    type: { type: String, required: true, trim: true, maxlength: 160 },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    lockExpiresAt: Date,
    completedAt: Date,
    notification: { type: mongoose.Schema.Types.ObjectId, ref: "Notification" },
    lastError: { type: String, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

scheduledJobRunSchema.index({ completedAt: 1 }, { expireAfterSeconds: 2 * 365 * 24 * 60 * 60 });

export const ScheduledJobRun = mongoose.model("ScheduledJobRun", scheduledJobRunSchema);
