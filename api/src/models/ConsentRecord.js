import mongoose from "mongoose";

const consentRecordSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    policyVersion: { type: String, required: true, trim: true, maxlength: 40 },
    acceptedAt: { type: Date, default: Date.now, required: true },
    ip: { type: String, trim: true, maxlength: 120 },
    userAgent: { type: String, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

consentRecordSchema.index({ user: 1, policyVersion: 1 }, { unique: true });

export const ConsentRecord = mongoose.model("ConsentRecord", consentRecordSchema);
