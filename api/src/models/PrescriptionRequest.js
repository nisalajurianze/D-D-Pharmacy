import mongoose from "mongoose";
import { prescriptionStatuses } from "../constants/enums.js";

const prescriptionRequestSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    address: { type: String, trim: true, maxlength: 500 },
    preference: { type: String, enum: ["Delivery", "Store Pickup", "Not Sure"], default: "Not Sure" },
    message: { type: String, trim: true, maxlength: 3000 },
    doctor: {
      name: { type: String, trim: true, maxlength: 120 },
      clinic: { type: String, trim: true, maxlength: 160 },
      licenseNumber: { type: String, trim: true, maxlength: 80 },
      phone: { type: String, trim: true, maxlength: 32 }
    },
    prescriptionReference: { type: String, trim: true, maxlength: 80 },
    prescriptionExpiresAt: Date,
    doctorVerification: {
      status: { type: String, enum: ["Not Checked", "Verified", "Could Not Verify"], default: "Not Checked" },
      notes: { type: String, trim: true, maxlength: 1500 },
      checkedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      checkedAt: Date
    },
    uploads: {
      type: [
      {
        url: { type: String, trim: true, maxlength: 2000, validate: { validator: isSafeMediaLink, message: "Prescription upload URL must use https://" } },
        publicId: { type: String, trim: true, maxlength: 300 },
        fileType: { type: String, trim: true, maxlength: 120 },
        originalName: { type: String, trim: true, maxlength: 255 }
      }
      ],
      validate: { validator: maxItems(5), message: "Prescription requests cannot contain more than 5 uploads" }
    },
    status: { type: String, enum: prescriptionStatuses, default: "Prescription Received" },
    pharmacistReply: { type: String, trim: true, maxlength: 3000 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    linkedOrder: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    ocrAssist: {
      status: {
        type: String,
        enum: ["Not Requested", "Queued", "Processing", "Ready for Pharmacist Review", "Failed"],
        default: "Not Requested"
      },
      provider: { type: String, trim: true, maxlength: 120 },
      extractedText: { type: String, maxlength: 10_000 },
      suggestedMatches: {
        type: [
        {
          product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
          matchedText: { type: String, maxlength: 200 },
          confidence: { type: Number, min: 0, max: 1 }
        }
        ],
        validate: { validator: maxItems(30), message: "OCR assist cannot contain more than 30 suggestions" }
      },
      queuedAt: Date,
      processedAt: Date,
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      pharmacistConfirmedAt: Date,
      notes: { type: String, trim: true, maxlength: 1000 }
    },
    internalNotes: {
      type: [
      {
        note: { type: String, trim: true, maxlength: 1500 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        createdAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "Prescription requests cannot contain more than 200 internal notes" }
    },
    statusTimeline: {
      type: [
      {
        status: { type: String, trim: true, maxlength: 80 },
        note: { type: String, trim: true, maxlength: 500 },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        changedAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "Prescription requests cannot contain more than 200 timeline entries" }
    }
  },
  { timestamps: true }
);

prescriptionRequestSchema.index({ customer: 1, createdAt: -1 });
prescriptionRequestSchema.index({ status: 1, createdAt: -1 });
prescriptionRequestSchema.index({
  customerName: "text",
  phone: "text",
  message: "text",
  "doctor.name": "text",
  "doctor.clinic": "text",
  prescriptionReference: "text"
});

export const PrescriptionRequest = mongoose.model("PrescriptionRequest", prescriptionRequestSchema);

function isSafeMediaLink(value) {
  return !value || value.startsWith("https://");
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
