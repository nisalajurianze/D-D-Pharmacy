import { Readable } from "node:stream";
import { cloudinary } from "../config/cloudinary.js";
import { UploadAsset } from "../models/UploadAsset.js";
import { UploadPolicy } from "../models/Settings.js";
import { ApiError } from "../utils/ApiError.js";
import { env } from "../config/env.js";
import { scanBuffer } from "./malwareScanService.js";
import { AuditLog } from "../models/AuditLog.js";

const defaultAllowedMimeTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const defaultPrivatePurposes = ["prescription", "payment_receipt", "complaint_attachment", "chat_attachment", "review_photo"];

// Removed old stub in favor of separate scanBuffer import

function uploadBuffer(file, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
    Readable.from(file.buffer).pipe(stream);
  });
}

function hasSignature(buffer, signature, offset = 0) {
  if (!buffer || buffer.length < offset + signature.length) return false;
  return signature.every((byte, index) => buffer[offset + index] === byte);
}

function validateMagicBytes(file) {
  const buffer = file?.buffer;
  if (!Buffer.isBuffer(buffer)) throw new ApiError(400, "Upload file could not be validated");

  const valid =
    (file.mimetype === "image/jpeg" && hasSignature(buffer, [0xff, 0xd8, 0xff])) ||
    (file.mimetype === "image/png" && hasSignature(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
    (file.mimetype === "image/webp" &&
      hasSignature(buffer, [0x52, 0x49, 0x46, 0x46]) &&
      hasSignature(buffer, [0x57, 0x45, 0x42, 0x50], 8)) ||
    (file.mimetype === "application/pdf" && hasSignature(buffer, [0x25, 0x50, 0x44, 0x46]));

  if (!valid) {
    throw new ApiError(400, "File content does not match the declared upload type");
  }
}

export async function uploadToCloudinary({ file, purpose, owner, access = "private", relatedModel, relatedId, guestClaimTokenHash, guestClaimExpiresAt }) {
  if (!file) throw new ApiError(400, "Upload file is required");
  validateMagicBytes(file);

  const policy = await UploadPolicy.findOne({ key: "default" }).lean();
  const maxUploadMb = policy?.maxUploadMb || env.MAX_UPLOAD_MB;
  const allowedMimeTypes = new Set(policy?.allowedMimeTypes?.length ? policy.allowedMimeTypes : defaultAllowedMimeTypes);
  const privatePurposes = new Set([...defaultPrivatePurposes, ...(policy?.privateUploadPurposes || [])]);
  if (!allowedMimeTypes.has(file.mimetype)) {
    throw new ApiError(400, "This file type is not allowed by the current upload policy");
  }
  if (file.size > maxUploadMb * 1024 * 1024) {
    throw new ApiError(400, `Upload exceeds the ${maxUploadMb} MB policy limit`);
  }

  const enforcedAccess = privatePurposes.has(purpose) ? "private" : access;
  const resourceType = file.mimetype === "application/pdf" ? "raw" : "image";
  const deliveryType = enforcedAccess === "private" ? "authenticated" : "upload";
  const folder = `premium-pharmacy/${purpose}`;
  const options = {
    folder,
    resource_type: resourceType,
    type: deliveryType,
    use_filename: false,
    unique_filename: true,
    overwrite: false
  };

  let scanInfo = { status: "clean", engine: "N/A", result: "N/A", scannedAt: null };

  // Optional AWS Rekognition moderation (only attach when explicitly configured on Cloudinary account)
  if (resourceType === "image" && process.env.CLOUDINARY_MODERATION === "aws_rek") {
    options.moderation = "aws_rek";
  } else if (resourceType === "raw" && file.mimetype === "application/pdf") {
    try {
      const scanResult = await scanBuffer(file.buffer);
      if (!scanResult.clean) {
        await AuditLog.create({
          actor: owner,
          actionType: "MALWARE_DETECTED",
          targetType: "UploadAsset",
          targetRecord: file.originalname,
          metadata: {
            fileName: file.originalname,
            fileSize: file.size,
            mimeType: file.mimetype,
            scanEngine: scanResult.engine,
            scanResult: scanResult.result
          }
        });
        throw new ApiError(400, `Malware scan failed: File rejected for security reasons. Found signature: ${scanResult.result}`);
      }
      scanInfo = {
        status: "clean",
        engine: scanResult.engine,
        result: scanResult.result,
        scannedAt: new Date()
      };
    } catch (err) {
      await AuditLog.create({
        actor: owner,
        actionType: "MALWARE_SCAN_FAILURE",
        targetType: "UploadAsset",
        targetRecord: file.originalname,
        metadata: {
          error: err.message,
          fileName: file.originalname,
          fileSize: file.size,
          mimeType: file.mimetype
        }
      });
      if (err instanceof ApiError) throw err;
      throw new ApiError(500, `Malware scan failed: Service temporarily unavailable or scanner timeout. Error: ${err.message}`);
    }
  }

  const result = await uploadBuffer(file, options);
  const deliveryUrl = enforcedAccess === "private"
    ? cloudinary.url(result.public_id, {
        secure: true,
        sign_url: true,
        type: deliveryType,
        resource_type: resourceType
      })
    : result.secure_url;

  return UploadAsset.create({
    owner,
    purpose,
    url: deliveryUrl,
    secureUrl: deliveryUrl,
    publicId: result.public_id,
    resourceType: result.resource_type,
    deliveryType,
    format: result.format,
    bytes: result.bytes,
    width: result.width,
    height: result.height,
    originalName: file.originalname,
    access: enforcedAccess,
    relatedModel,
    relatedId,
    guestClaimTokenHash,
    guestClaimExpiresAt,
    scanStatus: scanInfo.status,
    scanEngine: scanInfo.engine,
    scanResult: scanInfo.result,
    scannedAt: scanInfo.scannedAt
  });
}
