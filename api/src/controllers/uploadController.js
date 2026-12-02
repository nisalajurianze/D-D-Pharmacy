import { z } from "zod";
import { uploadPurposes } from "../constants/enums.js";
import { uploadToCloudinary } from "../services/uploadService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import crypto from "node:crypto";

export const uploadSchema = z.object({
  body: z.object({
    purpose: z.enum(uploadPurposes),
    access: z.enum(["public", "private"]).optional(),
    relatedModel: z.string().trim().max(80).optional(),
    relatedId: z.string().trim().regex(/^[a-f0-9]{24}$/i).optional()
  }).strict()
});

export const createUpload = asyncHandler(async (req, res) => {
  const body = req.validated.body;
  const guestClaimToken = !req.user && body.purpose === "prescription"
    ? crypto.randomBytes(32).toString("hex")
    : "";
  const asset = await uploadToCloudinary({
    file: req.file,
    purpose: body.purpose,
    owner: req.user?._id,
    access: body.access || "private",
    relatedModel: body.relatedModel,
    relatedId: body.relatedId,
    guestClaimTokenHash: guestClaimToken ? crypto.createHash("sha256").update(guestClaimToken).digest("hex") : undefined,
    guestClaimExpiresAt: guestClaimToken ? new Date(Date.now() + 15 * 60 * 1000) : undefined
  });

  const safeAsset = asset.toObject();
  delete safeAsset.guestClaimTokenHash;
  delete safeAsset.guestClaimExpiresAt;

  res.status(201).json({ success: true, data: { ...safeAsset, ...(guestClaimToken ? { guestClaimToken } : {}) } });
});
