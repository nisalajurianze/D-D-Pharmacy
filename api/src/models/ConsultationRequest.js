import mongoose from "mongoose";

const consultationRequestSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    preference: { type: String, enum: ["Call", "Video", "Chat", "In-Person"], default: "Call" },
    preferredAt: Date,
    message: { type: String, trim: true, maxlength: 3000 },
    status: { type: String, enum: ["Requested", "Approved", "Rejected", "Rescheduled", "Completed"], default: "Requested" },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    adminReply: { type: String, trim: true, maxlength: 3000 }
  },
  { timestamps: true }
);

consultationRequestSchema.index({ customer: 1, createdAt: -1 });
consultationRequestSchema.index({ status: 1, preferredAt: 1 });
consultationRequestSchema.index({ status: 1, createdAt: -1 });

export const ConsultationRequest = mongoose.model("ConsultationRequest", consultationRequestSchema);
