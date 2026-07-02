import mongoose from "mongoose";

const paymentReceiptSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    url: { type: String, required: true },
    publicId: String,
    fileType: { type: String, enum: ["image/jpeg", "image/png", "image/webp", "application/pdf"] },
    fileSize: Number,
    originalName: String,
    status: {
      type: String,
      enum: ["Submitted", "Under Review", "Approved", "Rejected"],
      default: "Submitted"
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    notes: String,
    verificationData: {
      verifiedAt: Date,
      referenceNumber: String,
      amount: Number
    }
  },
  { timestamps: true }
);

paymentReceiptSchema.index({ status: 1, createdAt: -1 });
paymentReceiptSchema.index({ reviewedBy: 1, reviewedAt: -1 });

export const PaymentReceipt = mongoose.model("PaymentReceipt", paymentReceiptSchema);
