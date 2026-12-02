import { Router } from "express";
import mongoSanitize from "express-mongo-sanitize";
import { createUpload, uploadSchema } from "../controllers/uploadController.js";
import { optionalAuthenticate } from "../middleware/auth.js";
import { upload } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { uploadRateLimiter } from "../middleware/security.js";
import { streamPrivateAsset } from "../services/privateAssetAccessService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const uploadRoutes = Router();
const customerUploadPurposes = new Set([
  "prescription",
  "payment_receipt",
  "profile_image",
  "complaint_attachment",
  "chat_attachment",
  "review_photo"
]);

uploadRoutes.get("/private/*", asyncHandler(streamPrivateAsset));

function requireSafeUploadAccess(req, _res, next) {
  if (req.body && typeof req.body === "object") {
    mongoSanitize.sanitize(req.body, { replaceWith: "_" });
  }
  const body = req.validated?.body || {};
  if (req.user) {
    if (req.user.role === "Customer" && (body.relatedModel || body.relatedId)) {
      throw new ApiError(400, "Upload relations are assigned by the server");
    }
    if (req.user.role === "Customer" && !customerUploadPurposes.has(body.purpose)) {
      throw new ApiError(403, "This upload type is restricted to pharmacy staff");
    }
    return next();
  }

  const isGuestPrescriptionUpload =
    body.purpose === "prescription" &&
    (body.access || "private") === "private" &&
    !body.relatedModel &&
    !body.relatedId;

  if (!isGuestPrescriptionUpload) {
    throw new ApiError(401, "Authentication required for this upload type");
  }
  return next();
}

uploadRoutes.use(optionalAuthenticate);
uploadRoutes.post("/", uploadRateLimiter, upload.single("file"), validate(uploadSchema), requireSafeUploadAccess, createUpload);
