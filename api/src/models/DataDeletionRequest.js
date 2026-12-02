import mongoose from "mongoose";

const dataDeletionRequestSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true
    },
    reason: { type: String, trim: true, maxlength: 1000 },
    adminNote: { type: String, trim: true, maxlength: 1000 },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    processedAt: { type: Date }
  },
  { timestamps: true }
);

dataDeletionRequestSchema.index({ user: 1, status: 1 });

export const DataDeletionRequest = mongoose.model("DataDeletionRequest", dataDeletionRequestSchema);
