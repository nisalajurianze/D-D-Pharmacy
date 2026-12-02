import mongoose from "mongoose";
import { uploadPurposes } from "../constants/enums.js";

const uploadAssetSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    purpose: { type: String, enum: uploadPurposes, required: true },
    url: { type: String, required: true, trim: true, maxlength: 2000, validate: { validator: isSafeMediaLink, message: "Upload URL must use https://" } },
    secureUrl: { type: String, trim: true, maxlength: 2000, validate: { validator: isSafeMediaLink, message: "Secure upload URL must use https://" } },
    publicId: { type: String, required: true, trim: true, maxlength: 300 },
    resourceType: { type: String, trim: true, maxlength: 40 },
    deliveryType: { type: String, enum: ["upload", "private", "authenticated"], default: "upload" },
    format: { type: String, trim: true, maxlength: 40 },
    bytes: { type: Number, min: 0 },
    width: { type: Number, min: 0 },
    height: { type: Number, min: 0 },
    originalName: { type: String, trim: true, maxlength: 255 },
    access: { type: String, enum: ["public", "private"], default: "private" },
    relatedModel: { type: String, trim: true, maxlength: 80 },
    relatedId: mongoose.Schema.Types.ObjectId,
    guestClaimTokenHash: { type: String, select: false, maxlength: 64 },
    guestClaimExpiresAt: { type: Date, select: false },
    scanStatus: { type: String, enum: ["quarantined", "clean", "failed", "rejected"], default: "clean" },
    scanEngine: { type: String, default: null },
    scanResult: { type: String, default: null },
    scannedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

uploadAssetSchema.index({ owner: 1, createdAt: -1 });
uploadAssetSchema.index({ purpose: 1, relatedModel: 1, relatedId: 1 });

export const UploadAsset = mongoose.model("UploadAsset", uploadAssetSchema);

function isSafeMediaLink(value) {
  return !value || value.startsWith("https://");
}
