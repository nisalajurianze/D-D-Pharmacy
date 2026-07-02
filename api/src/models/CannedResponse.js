import mongoose from "mongoose";

const cannedResponseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, trim: true, default: "General", maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    safetyLevel: {
      type: String,
      enum: ["General", "Medical Review Required", "Prescription", "Order", "Delivery"],
      default: "General"
    },
    status: { type: String, enum: ["Active", "Draft", "Archived"], default: "Active" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

cannedResponseSchema.index({ title: "text", category: "text", body: "text" });
cannedResponseSchema.index({ status: 1, category: 1 });

export const CannedResponse = mongoose.model("CannedResponse", cannedResponseSchema);
