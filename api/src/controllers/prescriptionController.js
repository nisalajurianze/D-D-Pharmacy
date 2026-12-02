import { z } from "zod";
import { PrescriptionRequest } from "../models/PrescriptionRequest.js";
import { createNotification } from "../services/notificationService.js";
import { emitPrescriptionUploaded } from "../services/realtimeService.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { buildTextSearch } from "../utils/search.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { queuePrescriptionOcrAssist } from "../services/ocrAssistService.js";
import { UploadAsset } from "../models/UploadAsset.js";
import { User } from "../models/User.js";
import { prescriptionStatuses } from "../constants/enums.js";
import { Product } from "../models/Product.js";
import crypto from "node:crypto";

export const prescriptionSchema = z.object({
  body: z.object({
    customerName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(5).max(32),
    address: z.string().trim().max(500).optional(),
    preference: z.enum(["Delivery", "Store Pickup", "Not Sure"]).optional(),
    message: z.string().trim().max(3000).optional(),
    doctor: z.object({
      name: z.string().trim().max(120).optional(),
      clinic: z.string().trim().max(160).optional(),
      licenseNumber: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(32).optional()
    }).strict().optional(),
    prescriptionReference: z.string().trim().max(80).optional(),
    turnstileToken: z.string().trim().max(2048).optional(),
    uploads: z.array(z.object({
      publicId: z.string().trim().min(1).max(300),
      originalName: z.string().trim().max(255).optional(),
      guestClaimToken: z.string().trim().regex(/^[a-f0-9]{64}$/i).optional()
    }).strict()).min(1).max(5)
  }).strict()
});
const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);

export const updatePrescriptionSchema = z.object({
  body: z.object({
    status: z.enum(prescriptionStatuses).optional(),
    assignedTo: z.union([objectIdSchema, z.literal("")]).optional(),
    pharmacistReply: z.string().trim().max(3000).optional(),
    internalNote: z.string().trim().max(1500).optional(),
    prescriptionExpiresAt: z.string().trim().max(40).optional(),
    doctorVerificationStatus: z.enum(["Not Checked", "Verified", "Could Not Verify"]).optional(),
    doctorVerificationNote: z.string().trim().max(1500).optional(),
    note: z.string().trim().max(500).optional()
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one prescription update")
});

export const updateOcrAssistSchema = z.object({
  body: z.object({
    status: z.enum(["Queued", "Processing", "Ready for Pharmacist Review", "Failed"]).optional(),
    extractedText: z.string().max(10_000).optional(),
    suggestedMatches: z.array(z.object({
      product: objectIdSchema,
      matchedText: z.string().max(200).optional(),
      confidence: z.number().min(0).max(1).optional()
    }).strict()).max(30).optional(),
    notes: z.string().max(1000).optional(),
    pharmacistConfirmed: z.boolean().optional()
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one OCR assist update")
});

export const createPrescription = asyncHandler(async (req, res) => {
  // SEC-04: Use validated body instead of raw req.body to prevent mass assignment
  const { customerName, phone, address, preference, message, doctor, prescriptionReference, uploads } = req.validated?.body || req.body;
  const publicIds = [...new Set(uploads.map((upload) => upload.publicId))];
  const ownerFilter = req.user?._id ? { owner: req.user._id } : { owner: { $exists: false } };
  const assets = await UploadAsset.find({
    publicId: { $in: publicIds },
    purpose: "prescription",
    access: "private",
    relatedId: { $exists: false },
    ...ownerFilter
  }).select("+guestClaimTokenHash +guestClaimExpiresAt");
  if (assets.length !== publicIds.length) throw new ApiError(400, "One or more prescription uploads are invalid");
  if (!req.user?._id) {
    const submittedByPublicId = new Map(uploads.map((upload) => [upload.publicId, upload.guestClaimToken]));
    const validGuestClaims = assets.every((asset) => (
      asset.guestClaimExpiresAt > new Date()
      && safeGuestClaimToken(submittedByPublicId.get(asset.publicId), asset.guestClaimTokenHash)
    ));
    if (!validGuestClaims) throw new ApiError(400, "One or more guest prescription upload claims are invalid or expired");
  }

  const prescription = await PrescriptionRequest.create({
    customerName,
    phone,
    address,
    preference,
    message,
    doctor,
    prescriptionReference,
    uploads: assets.map((asset) => ({
      url: asset.url,
      publicId: asset.publicId,
      fileType: asset.format,
      originalName: asset.originalName
    })),
    customer: req.user?._id,
    statusTimeline: [{ status: "Prescription Received", note: "Customer submitted prescription for review" }]
  });
  const assetIds = assets.map((asset) => asset._id);
  try {
    const claim = await UploadAsset.updateMany(
      { _id: { $in: assetIds }, relatedId: { $exists: false } },
      {
        $set: { relatedModel: "PrescriptionRequest", relatedId: prescription._id },
        $unset: { guestClaimTokenHash: 1, guestClaimExpiresAt: 1 }
      }
    );
    if (claim.modifiedCount !== assetIds.length) {
      throw new ApiError(409, "One or more prescription uploads were already linked. Upload a fresh file and try again.");
    }
  } catch (error) {
    await UploadAsset.updateMany(
      { _id: { $in: assetIds }, relatedModel: "PrescriptionRequest", relatedId: prescription._id },
      { $unset: { relatedModel: 1, relatedId: 1 } }
    );
    await prescription.deleteOne();
    throw error;
  }

  if (req.user?._id) {
    await createNotification({
      recipient: req.user._id,
      type: "prescription_uploaded",
      title: "Prescription received",
      message: "Your prescription was received. A pharmacist/admin will review it before confirmation.",
      relatedModel: "PrescriptionRequest",
      relatedId: prescription._id,
      email: req.user.email
    });
  }
  await createNotification({
    audience: "Admin",
    type: "prescription_review",
    title: "Prescription review requested",
    message: `${customerName} submitted a prescription for pharmacist review.`,
    relatedModel: "PrescriptionRequest",
    relatedId: prescription._id
  });

  emitPrescriptionUploaded(prescription);

  res.status(201).json({ success: true, data: prescription });
});

export const listPrescriptions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = req.user.role === "Customer" ? { customer: req.user._id } : {};
  if (req.query.status) filters.status = req.query.status;
  Object.assign(filters, buildTextSearch(req.query.search, ["customerName", "phone", "message", "doctor.name", "doctor.clinic", "prescriptionReference"]));

  const [docs, total] = await Promise.all([
    PrescriptionRequest.find(filters)
      .populate("customer assignedTo linkedOrder", "name email phone orderNumber")
      .populate("ocrAssist.suggestedMatches.product", "name slug sku")
      .sort("-createdAt").skip(skip).limit(limit),
    PrescriptionRequest.countDocuments(filters)
  ]);

  res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
});

export const getPrescription = asyncHandler(async (req, res) => {
  const prescription = await PrescriptionRequest.findById(req.params.id)
    .populate("customer assignedTo linkedOrder", "name email phone orderNumber status")
    .populate("ocrAssist.suggestedMatches.product", "name slug sku price stockQuantity stockStatus");
  if (!prescription) throw new ApiError(404, "Prescription request not found");

  if (req.user.role === "Customer" && String(prescription.customer?._id || prescription.customer) !== String(req.user._id)) {
    throw new ApiError(403, "You do not have access to this prescription request");
  }

  res.json({ success: true, data: prescription });
});

export const updatePrescription = asyncHandler(async (req, res) => {
  const prescription = await PrescriptionRequest.findById(req.params.id).populate("customer", "email");
  if (!prescription) throw new ApiError(404, "Prescription request not found");

  const body = req.validated.body;
  const previous = prescription.status;
  if (body.assignedTo) {
    const assignee = await User.exists({
      _id: body.assignedTo,
      role: { $in: ["Super Admin", "Admin", "Pharmacist / Staff"] },
      status: "Active"
    });
    if (!assignee) throw new ApiError(400, "Prescription assignee must be an active pharmacy staff account");
  }

  // Only allow specific fields to be updated — prevent mass assignment
  if (body.status !== undefined) prescription.status = body.status;
  if (body.assignedTo !== undefined) prescription.assignedTo = body.assignedTo || undefined;
  if (body.pharmacistReply !== undefined) prescription.pharmacistReply = body.pharmacistReply;
  if (body.prescriptionExpiresAt !== undefined) {
    const expiresAt = body.prescriptionExpiresAt ? new Date(body.prescriptionExpiresAt) : null;
    if (body.prescriptionExpiresAt && Number.isNaN(expiresAt.getTime())) throw new ApiError(400, "Invalid prescription expiry date");
    prescription.prescriptionExpiresAt = expiresAt || undefined;
  }
  prescription.doctorVerification ||= {};
  if (body.doctorVerificationStatus !== undefined) {
    prescription.doctorVerification.status = body.doctorVerificationStatus;
    prescription.doctorVerification.checkedBy = req.user._id;
    prescription.doctorVerification.checkedAt = new Date();
  }
  if (body.doctorVerificationNote !== undefined) {
    prescription.doctorVerification.notes = body.doctorVerificationNote;
    prescription.doctorVerification.checkedBy = req.user._id;
    prescription.doctorVerification.checkedAt = new Date();
  }
  if (body.status && isExpiredPrescription(prescription.prescriptionExpiresAt) && ["Order Created", "Customer Confirmed", "Ready", "Completed"].includes(body.status)) {
    throw new ApiError(400, "Expired prescriptions cannot move forward without a fresh upload or pharmacist override note.");
  }
  // Internal notes appended, not overwritten
  if (body.internalNote) {
    prescription.internalNotes.push({ note: body.internalNote, createdBy: req.user._id });
  }

  if (body.status && body.status !== previous) {
    prescription.statusTimeline.push({ status: body.status, note: body.note || "", changedBy: req.user._id });
  }
  await prescription.save();

  if (prescription.customer && body.status && body.status !== previous) {
    await createNotification({
      recipient: prescription.customer._id,
      type: "prescription_status_updated",
      title: "Prescription update",
      message: `Your prescription status is now ${prescription.status}.`,
      relatedModel: "PrescriptionRequest",
      relatedId: prescription._id,
      email: prescription.customer.email
    });
  }

  res.json({ success: true, data: prescription });
});

function isExpiredPrescription(value) {
  if (!value) return false;
  const expiresAt = new Date(value);
  if (Number.isNaN(expiresAt.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return expiresAt < today;
}

export const queueOcrAssist = asyncHandler(async (req, res) => {
  const prescription = await queuePrescriptionOcrAssist(req.params.id);
  res.status(202).json({ success: true, data: prescription });
});

export const updateOcrAssist = asyncHandler(async (req, res) => {
  const prescription = await PrescriptionRequest.findById(req.params.id);
  if (!prescription) throw new ApiError(404, "Prescription request not found");

  const body = req.validated.body;
  const productIds = [...new Set((body.suggestedMatches || []).map((match) => match.product))];
  if (productIds.length && await Product.countDocuments({ _id: { $in: productIds } }) !== productIds.length) {
    throw new ApiError(400, "One or more OCR product suggestions do not exist");
  }
  applyOcrAssistReview(prescription.ocrAssist, body, req.user._id);
  await prescription.save();

  res.json({ success: true, data: prescription });
});

export function applyOcrAssistReview(ocrAssist, body, reviewedBy, processedAt = new Date()) {
  if (body.status !== undefined) ocrAssist.status = body.status;
  if (body.extractedText !== undefined) ocrAssist.extractedText = body.extractedText;
  if (Array.isArray(body.suggestedMatches)) {
    ocrAssist.suggestedMatches = body.suggestedMatches.map((match) => ({
      product: match.product,
      matchedText: match.matchedText || "",
      confidence: match.confidence ?? 0
    }));
  }
  ocrAssist.processedAt = processedAt;
  ocrAssist.reviewedBy = reviewedBy;
  if (body.notes !== undefined) ocrAssist.notes = body.notes;
  if (body.pharmacistConfirmed === true) ocrAssist.pharmacistConfirmedAt = processedAt;
}

function safeGuestClaimToken(token, hash) {
  if (!token || !hash) return false;
  const submittedHash = crypto.createHash("sha256").update(token).digest("hex");
  const left = Buffer.from(submittedHash);
  const right = Buffer.from(hash);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
