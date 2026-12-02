import { z } from "zod";
import { ConsentRecord } from "../models/ConsentRecord.js";
import { DataDeletionRequest } from "../models/DataDeletionRequest.js";
import { User } from "../models/User.js";
import { Cart } from "../models/Cart.js";
import { Wishlist } from "../models/Wishlist.js";
import { MedicineSubscription } from "../models/MedicineSubscription.js";
import { Order } from "../models/Order.js";
import { PrescriptionRequest } from "../models/PrescriptionRequest.js";
import { ComplaintReturn } from "../models/ComplaintReturn.js";
import { ConsultationRequest } from "../models/ConsultationRequest.js";
import { AuditLog } from "../models/AuditLog.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const consentSchema = z.object({
  body: z.object({
    policyVersion: z.string().trim().min(1).max(40)
  }).strict()
});

export const deletionRequestSchema = z.object({
  body: z.object({
    reason: z.string().trim().max(1000).optional()
  }).strict()
});

export const recordConsent = asyncHandler(async (req, res) => {
  const { policyVersion } = req.validated.body;
  const ip = req.ip || req.headers["x-forwarded-for"] || req.socket.remoteAddress;
  const userAgent = req.headers["user-agent"];

  await ConsentRecord.findOneAndUpdate(
    { user: req.user._id, policyVersion },
    { acceptedAt: new Date(), ip, userAgent },
    { upsert: true, new: true }
  );

  res.json({ success: true, message: "Consent registered successfully" });
});

export const requestDeletion = asyncHandler(async (req, res) => {
  const { reason } = req.validated.body;

  // Check if there is already a pending request
  const existing = await DataDeletionRequest.findOne({ user: req.user._id, status: "pending" });
  if (existing) {
    throw new ApiError(400, "You already have a pending deletion request under review");
  }

  await DataDeletionRequest.create({
    user: req.user._id,
    reason
  });

  res.json({
    success: true,
    message: "Your account deletion request has been registered and is pending administrator review."
  });
});

export const exportData = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [
    user,
    cart,
    wishlistItems,
    subscriptions,
    orders,
    prescriptions,
    complaints,
    consultations
  ] = await Promise.all([
    User.findById(userId)
      .select("-password -passwordChangedAt -refreshTokenHash -twoFactorSecretEncrypted -twoFactorPendingSecretEncrypted -twoFactorRecoveryCodeHashes -activeSessions")
      .lean(),
    Cart.findOne({ customer: userId }).lean(),
    Wishlist.find({ user: userId }).populate("product", "name slug price").lean(),
    MedicineSubscription.find({ customer: userId }).lean(),
    Order.find({ customer: userId }).lean(),
    PrescriptionRequest.find({ customer: userId }).lean(),
    ComplaintReturn.find({ customer: userId }).lean(),
    ConsultationRequest.find({ customer: userId }).lean()
  ]);

  if (user) {
    delete user.twoFactorRecoveryCodeHashes;
  }

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    personalDetails: user || {},
    shoppingCart: cart?.items || [],
    wishlist: wishlistItems || [],
    medicineSubscriptions: subscriptions || [],
    orders: orders || [],
    prescriptions: prescriptions || [],
    complaintsAndReturns: complaints || [],
    consultationRequests: consultations || []
  };

  res.setHeader("Content-Disposition", `attachment; filename="pharmacy-data-export-${userId}.json"`);
  res.setHeader("Content-Type", "application/json");
  res.json({ success: true, data: exportPayload });
});

export const adminProcessDeletionSchema = z.object({
  body: z.object({
    status: z.enum(["approved", "rejected"]),
    adminNote: z.string().trim().max(1000).optional()
  }).strict()
});

export const adminListDeletionRequests = asyncHandler(async (req, res) => {
  const requests = await DataDeletionRequest.find()
    .populate("user", "name email phone role")
    .populate("processedBy", "name email")
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: requests });
});

export const adminProcessDeletionRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, adminNote } = req.validated.body;

  const request = await DataDeletionRequest.findById(id);
  if (!request) throw new ApiError(404, "Deletion request not found");
  if (request.status !== "pending") {
    throw new ApiError(400, `Request has already been processed and is currently ${request.status}`);
  }

  if (status === "approved") {
    const user = await User.findById(request.user);
    if (user) {
      const anonymizedId = user._id.toString();

      // Scramble personal data fields to anonymize user in compliance with privacy guidelines
      user.name = "Anonymized User";
      user.email = `anonymized_${anonymizedId}@pharmacy.test`;
      user.phone = "0000000000";
      user.avatar = undefined;
      user.addresses = [];
      user.healthProfile = undefined;
      user.customerTags = [];
      user.crmSegments = [];
      user.pushSubscriptions = [];
      user.nativePushTokens = [];
      user.status = "Deactivated";
      if (user.authProviders) {
        user.authProviders.googleId = undefined;
      }
      user.twoFactorEnabled = false;
      user.twoFactorSecretEncrypted = undefined;
      user.twoFactorPendingSecretEncrypted = undefined;
      user.twoFactorRecoveryCodeHashes = [];
      user.emailVerificationTokenHash = undefined;
      user.passwordResetTokenHash = undefined;
      user.phoneLoginOtpHash = undefined;
      user.refreshTokenHash = undefined;
      user.activeSessions = [];

      await user.save();
      await Promise.all([
        Cart.deleteMany({ customer: user._id }),
        Wishlist.deleteMany({ user: user._id })
      ]);
    }

    request.status = "approved";
  } else {
    request.status = "rejected";
  }

  request.adminNote = adminNote || "";
  request.processedBy = req.user._id;
  request.processedAt = new Date();
  await request.save();

  // Log audit action for regulatory trace
  await AuditLog.create({
    actor: req.user._id,
    actionType: status === "approved" ? "USER_ANONYMIZED_PRIVACY" : "USER_DELETION_REJECTED",
    targetType: "User",
    targetRecord: request.user.toString(),
    metadata: {
      requestId: request._id,
      adminNote
    }
  });

  res.json({
    success: true,
    message: `Account deletion request was successfully processed as ${status}`,
    data: request
  });
});
