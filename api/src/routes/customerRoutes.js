import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { listNotifications, markNotificationRead, markAllNotificationsRead, getUnreadNotificationCount, streamNotifications } from "../controllers/notificationController.js";
import { requestAvailability, availabilityRequestSchema } from "../controllers/productController.js";
import { refreshReviewProductRating } from "../controllers/adminCareController.js";
import { createCrudController } from "../controllers/crudController.js";
import { authenticate } from "../middleware/auth.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { AvailabilityRequest } from "../models/AvailabilityRequest.js";
import { ComplaintReturn } from "../models/ComplaintReturn.js";
import { ConsultationRequest } from "../models/ConsultationRequest.js";
import { ProductQuestion } from "../models/ProductQuestion.js";
import { Review } from "../models/Review.js";
import { Wishlist } from "../models/Wishlist.js";
import { validate } from "../middleware/validate.js";
import { User, normalizePhoneNumber } from "../models/User.js";
import { UploadAsset } from "../models/UploadAsset.js";
import { vapidPublicKey } from "../config/webpush.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { cancelMyMedicineSubscription, createMedicineSubscription, createMedicineSubscriptionSchema, listMyMedicineSubscriptions } from "../controllers/subscriptionController.js";
import { Branch } from "../models/Branch.js";
import { messageRateLimiter, sensitiveRateLimiter } from "../middleware/security.js";
import { customerCartRoutes } from "./customerCartRoutes.js";
import { customerPrivacyRoutes } from "./customerPrivacyRoutes.js";

export const customerRoutes = Router();

const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const shortText = (max) => z.string().trim().max(max).optional();
const addressInputSchema = z.object({
  label: shortText(60),
  recipientName: shortText(120),
  phone: shortText(32),
  line1: shortText(240),
  line2: shortText(240),
  city: shortText(120),
  area: shortText(120),
  mapLink: z.union([z.string().trim().url().max(1000).refine((value) => value.startsWith("https://"), "Map link must use https://"), z.literal("")]).optional(),
  notes: shortText(500),
  isDefault: z.boolean().optional()
}).strict();
const addressCreateSchema = z.object({
  body: addressInputSchema.extend({
    recipientName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(5).max(32),
    line1: z.string().trim().min(3).max(240),
    city: z.string().trim().min(2).max(120),
    area: z.string().trim().min(2).max(120)
  })
});
const addressUpdateSchema = z.object({
  body: addressInputSchema.refine((body) => Object.keys(body).length > 0, {
    message: "At least one address field is required"
  })
});
const wishlistSchema = z.object({ body: z.object({ productId: objectIdSchema }).strict() });
const pushSubscriptionSchema = z.object({
  body: z.object({
    subscription: z.object({
      endpoint: z.string().trim().url().max(2000),
      expirationTime: z.number().nullable().optional(),
      keys: z.object({
        p256dh: z.string().trim().min(1).max(500),
        auth: z.string().trim().min(1).max(500)
      }).strict()
    }).strict()
  }).strict()
});
const pushUnsubscribeSchema = z.object({ body: z.object({ endpoint: z.string().trim().url().max(2000) }).strict() });
const nativePushSubscribeSchema = z.object({
  body: z.object({
    token: z.string().trim().min(20).max(4096),
    platform: z.literal("android"),
    deviceName: z.string().trim().max(120).optional()
  }).strict()
});
const nativePushUnsubscribeSchema = z.object({ body: z.object({ token: z.string().trim().min(20).max(4096) }).strict() });

const profileUpdateSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(24).optional(),
    selectedBranch: z.union([z.string().trim().regex(/^[a-f0-9]{24}$/i), z.literal("")]).optional()
  }).strict().refine((body) => body.name !== undefined || body.phone !== undefined || body.selectedBranch !== undefined, {
    message: "At least one profile field is required"
  })
});

const passwordChangeSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128)
  }).strict()
});

const avatarSchema = z.object({
  body: z.object({
    publicId: z.string().trim().min(1).max(300)
  }).strict()
});

const notificationPreferencesSchema = z.object({
  body: z.object({
    order: z.boolean().optional(),
    prescription: z.boolean().optional(),
    payment: z.boolean().optional(),
    promotions: z.boolean().optional(),
    sound: z.boolean().optional(),
    vibration: z.boolean().optional()
  }).strict().refine((body) => Object.keys(body).length > 0, {
    message: "At least one notification preference is required"
  })
});

const healthProfileSchema = z.object({
  body: z.object({
    allergies: z.array(z.string().trim().max(80)).max(20).optional(),
    chronicConditions: z.array(z.string().trim().max(80)).max(20).optional(),
    notes: z.string().trim().max(1000).optional()
  }).strict()
});

function publicCustomer(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    permissions: user.effectivePermissions?.() || user.permissions || [],
    status: user.status,
    avatar: user.avatar,
    addresses: user.addresses,
    selectedBranch: user.selectedBranch,
    loyaltyPoints: user.loyaltyPoints,
    referralCode: user.referralCode,
    referredBy: user.referredBy,
    emailVerified: Boolean(user.emailVerifiedAt),
    crmSegments: user.crmSegments || [],
    twoFactorEnabled: user.twoFactorEnabled,
    notificationPreferences: user.notificationPreferences,
    healthProfile: user.healthProfile
  };
}

customerRoutes.use(authenticate);
customerRoutes.get("/profile", asyncHandler(async (req, res) => {
  res.json({ success: true, data: publicCustomer(req.user) });
}));
customerRoutes.patch(
  "/profile",
  validate(profileUpdateSchema),
  asyncHandler(async (req, res) => {
    const { name, phone, selectedBranch } = req.validated.body;
    const update = {};
    if (name !== undefined) update.name = name;
    if (phone !== undefined) {
      update.phone = phone;
      update.phoneNormalized = normalizePhoneNumber(phone);
    }
    if (selectedBranch !== undefined) {
      if (selectedBranch && !(await Branch.exists({ _id: selectedBranch, status: "Active" }))) {
        throw new ApiError(400, "Selected branch is not available");
      }
      if (selectedBranch) update.selectedBranch = selectedBranch;
    }

    const mutation = { $set: update };
    if (selectedBranch === "") mutation.$unset = { selectedBranch: 1 };
    const user = await User.findByIdAndUpdate(
      req.user._id,
      mutation,
      { new: true, runValidators: true }
    );
    if (!user) throw new ApiError(404, "User not found");

    res.json({ success: true, data: publicCustomer(user) });
  })
);
customerRoutes.patch(
  "/profile/avatar",
  validate(avatarSchema),
  asyncHandler(async (req, res) => {
    const asset = await UploadAsset.findOne({
      publicId: req.validated.body.publicId,
      owner: req.user._id,
      purpose: "profile_image",
      access: "public"
    });
    if (!asset) throw new ApiError(400, "Profile image upload not found");
    const claim = await UploadAsset.updateOne(
      {
        _id: asset._id,
        $or: [
          { relatedId: { $exists: false } },
          { relatedModel: "User", relatedId: req.user._id }
        ]
      },
      { $set: { relatedModel: "User", relatedId: req.user._id } }
    );
    if (!claim.matchedCount) throw new ApiError(409, "Profile image upload is already in use");

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: { url: asset.url, publicId: asset.publicId } },
      { new: true, runValidators: true }
    );
    if (!user) throw new ApiError(404, "User not found");

    res.json({ success: true, data: publicCustomer(user) });
  })
);

customerRoutes.patch(
  "/password",
  sensitiveRateLimiter,
  validate(passwordChangeSchema),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select("+password");
    if (!user) throw new ApiError(404, "User not found");

    const matches = await user.comparePassword(req.validated.body.currentPassword);
    if (!matches) throw new ApiError(401, "Current password is incorrect");

    user.password = req.validated.body.newPassword;
    await user.save();
    res.json({ success: true, data: null });
  })
);

customerRoutes.get(
  "/sessions",
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select("+activeSessions +refreshTokenHash");
    if (!user) throw new ApiError(404, "User not found");

    const currentToken = req.cookies?.refreshToken;
    const currentHash = currentToken ? crypto.createHash("sha256").update(currentToken).digest("hex") : user.refreshTokenHash;

    const sessions = (user.activeSessions || []).map((sess) => ({
      id: sess._id,
      deviceName: sess.deviceName || "Web Browser",
      ip: sess.ip || "Unknown IP",
      lastActiveAt: sess.lastActiveAt || sess.createdAt || new Date(),
      isCurrent: Boolean(currentHash && sess.tokenHash === currentHash)
    }));

    if (sessions.length === 0 && user.refreshTokenHash) {
      sessions.push({
        id: "current-legacy",
        deviceName: "Web Browser (Current Device)",
        ip: "Current Device",
        lastActiveAt: user.lastLoginAt || new Date(),
        isCurrent: true
      });
    }

    res.json({ success: true, data: sessions });
  })
);

customerRoutes.delete(
  "/sessions/:id",
  sensitiveRateLimiter,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).select("+activeSessions +refreshTokenHash");
    if (!user) throw new ApiError(404, "User not found");

    if (req.params.id === "all") {
      const currentToken = req.cookies?.refreshToken;
      const currentHash = currentToken ? crypto.createHash("sha256").update(currentToken).digest("hex") : null;

      if (currentHash && user.activeSessions) {
        user.activeSessions = user.activeSessions.filter((sess) => sess.tokenHash === currentHash);
      } else {
        user.activeSessions = [];
      }
      if (!currentHash || user.refreshTokenHash !== currentHash) {
        user.refreshTokenHash = undefined;
      }
      await user.save();
      return res.json({ success: true, message: "Logged out from all other devices", data: { revokedAllOthers: true } });
    }

    if (!user.activeSessions || user.activeSessions.length === 0) {
      throw new ApiError(404, "Session not found");
    }
    const targetIndex = user.activeSessions.findIndex((s) => s._id?.toString() === req.params.id);
    if (targetIndex === -1) {
      throw new ApiError(404, "Session not found");
    }
    const removed = user.activeSessions[targetIndex];
    user.activeSessions.splice(targetIndex, 1);
    const currentToken = req.cookies?.refreshToken;
    const currentHash = currentToken ? crypto.createHash("sha256").update(currentToken).digest("hex") : null;
    if (removed.tokenHash && removed.tokenHash === user.refreshTokenHash) {
      user.refreshTokenHash = undefined;
    }
    await user.save();
    if (currentHash && removed.tokenHash === currentHash) {
      res.clearCookie("accessToken");
      res.clearCookie("refreshToken");
    }

    res.json({ success: true, message: "Session revoked", data: { id: req.params.id } });
  })
);

customerRoutes.get(
  "/loyalty-history",
  asyncHandler(async (req, res) => {
    const orders = await Order.find({
      customer: req.user._id,
      $or: [
        { loyaltyPointsEarned: { $gt: 0 } },
        { loyaltyPointsRedeemed: { $gt: 0 } }
      ]
    }).select("orderNumber status total loyaltyPointsEarned loyaltyPointsRedeemed loyaltyPointsDiscount createdAt updatedAt").sort("-createdAt").limit(100);

    const entries = orders.flatMap((order) => {
      const rows = [];
      if (order.loyaltyPointsEarned > 0) {
        rows.push({
          type: "earned",
          points: order.loyaltyPointsEarned,
          orderNumber: order.orderNumber,
          orderId: order._id,
          description: `Earned from ${order.orderNumber}`,
          createdAt: order.updatedAt || order.createdAt
        });
      }
      if (order.loyaltyPointsRedeemed > 0) {
        rows.push({
          type: "redeemed",
          points: -order.loyaltyPointsRedeemed,
          value: order.loyaltyPointsDiscount,
          orderNumber: order.orderNumber,
          orderId: order._id,
          description: `Redeemed on ${order.orderNumber}`,
          createdAt: order.createdAt
        });
      }
      return rows;
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({ success: true, data: { currentPoints: req.user.loyaltyPoints || 0, entries } });
  })
);

customerRoutes.get(
  "/referral",
  asyncHandler(async (req, res) => {
    let user = req.user;
    if (!user.referralCode) {
      user = await User.findByIdAndUpdate(
        req.user._id,
        { referralCode: `PH${String(req.user._id).slice(-8).toUpperCase()}` },
        { new: true, runValidators: true }
      );
    }
    const referrals = await User.find({ referredBy: req.user._id }).select("name email createdAt referralRewardedAt").sort("-createdAt").limit(50);
    res.json({ success: true, data: { referralCode: user.referralCode, referrals } });
  })
);
customerRoutes.get(
  "/notification-preferences",
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: req.user.notificationPreferences || {} });
  })
);
customerRoutes.patch(
  "/notification-preferences",
  validate(notificationPreferencesSchema),
  asyncHandler(async (req, res) => {
    const update = {};
    for (const [key, value] of Object.entries(req.validated.body)) {
      update[`notificationPreferences.${key}`] = value;
    }
    const user = await User.findByIdAndUpdate(req.user._id, { $set: update }, { new: true, runValidators: true });
    if (!user) throw new ApiError(404, "User not found");
    res.json({ success: true, data: user.notificationPreferences || {} });
  })
);
customerRoutes.patch(
  "/health-profile",
  validate(healthProfileSchema),
  asyncHandler(async (req, res) => {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { healthProfile: req.validated.body } },
      { new: true, runValidators: true }
    );
    if (!user) throw new ApiError(404, "User not found");
    res.json({ success: true, data: user.healthProfile || {} });
  })
);
customerRoutes.get("/notifications", listNotifications);
customerRoutes.get("/notifications/stream", streamNotifications);
customerRoutes.patch("/notifications/:id/read", markNotificationRead);
customerRoutes.patch("/notifications/read-all", markAllNotificationsRead);
customerRoutes.get("/notifications/unread-count", getUnreadNotificationCount);
customerRoutes.post("/products/:id/availability-request", messageRateLimiter, validate(availabilityRequestSchema), requestAvailability);
customerRoutes.get("/medicine-subscriptions", listMyMedicineSubscriptions);
customerRoutes.post("/medicine-subscriptions", messageRateLimiter, validate(createMedicineSubscriptionSchema), createMedicineSubscription);
customerRoutes.patch("/medicine-subscriptions/:id/cancel", cancelMyMedicineSubscription);

mountOwnedResource("/product-questions", ProductQuestion, {
  blockedFields: ["answer", "answeredBy", "answeredAt", "status", "helpfulVoters"],
  prepareCreate: prepareProductQuestionCreate
});
mountOwnedResource("/reviews", Review, {
  blockedFields: ["status"],
  prepareCreate: prepareReviewCreate,
  afterCreate: claimPreparedAssets("Review"),
  listFilter: { status: { $ne: "Deleted" } }
});
mountOwnedResource("/complaints", ComplaintReturn, {
  blockedFields: ["status", "assignedTo", "adminReply", "resolution", "internalNotes"],
  prepareCreate: prepareComplaintCreate,
  afterCreate: claimPreparedAssets("ComplaintReturn")
});
mountOwnedResource("/consultations", ConsultationRequest, {
  blockedFields: ["status", "assignedTo", "adminNotes", "adminReply"],
  prepareCreate: prepareConsultationCreate
});

// Soft-delete via status update for customer-owned resources
customerRoutes.patch(
  "/product-questions/:id",
  asyncHandler(async (req, res) => {
    // Customers can only update the question text
    const safeUpdate = {};
    if (req.body.question !== undefined) safeUpdate.question = requiredText(req.body.question, 2000, "Question");
    if (Object.keys(safeUpdate).length === 0) throw new ApiError(400, "No question updates provided");
    const update = await ProductQuestion.findOneAndUpdate(
      { _id: req.params.id, customer: req.user._id },
      { $set: { ...safeUpdate, updatedAt: new Date() } },
      { new: true }
    );
    if (!update) throw new ApiError(404, "Question not found");
    res.json({ success: true, data: update });
  })
);
customerRoutes.post(
  "/product-questions/:id/vote",
  asyncHandler(async (req, res) => {
    const question = await ProductQuestion.findOneAndUpdate(
      { _id: req.params.id, status: "Answered" },
      { $addToSet: { helpfulVoters: req.user._id } },
      { new: true }
    ).select("helpfulVoters");
    if (!question) throw new ApiError(404, "Question not found");
    res.json({
      success: true,
      data: {
        id: req.params.id,
        helpfulVotes: question.helpfulVoters?.length || 0,
        voted: true
      }
    });
  })
);
customerRoutes.patch(
  "/reviews/:id",
  asyncHandler(async (req, res) => {
    // Customers can only update rating and text. Edits return to moderation.
    const safeUpdate = {};
    if (req.body.rating !== undefined) safeUpdate.rating = ratingValue(req.body.rating);
    if (req.body.text !== undefined) safeUpdate.text = optionalTextValue(req.body.text, 2000, "Review");
    if (Object.keys(safeUpdate).length === 0) throw new ApiError(400, "No review updates provided");
    safeUpdate.status = "Pending";
    const update = await Review.findOneAndUpdate(
      { _id: req.params.id, customer: req.user._id, status: { $nin: ["Deleted", "Hidden"] } },
      { $set: { ...safeUpdate, updatedAt: new Date() } },
      { new: true }
    );
    if (!update) throw new ApiError(404, "Review not found");
    await refreshReviewProductRating(update);
    res.json({ success: true, data: update });
  })
);

customerRoutes.delete(
  "/reviews/:id",
  asyncHandler(async (req, res) => {
    const review = await Review.findOneAndUpdate(
      { _id: req.params.id, customer: req.user._id, status: { $ne: "Deleted" } },
      { $set: { status: "Deleted", updatedAt: new Date() } },
      { new: true }
    );
    if (!review) throw new ApiError(404, "Review not found");
    await refreshReviewProductRating(review);
    res.json({ success: true, data: { id: req.params.id } });
  })
);

// --- Product Questions: answer status + details ---
customerRoutes.get(
  "/product-questions/:id",
  asyncHandler(async (req, res) => {
    const question = await ProductQuestion.findOne({
      _id: req.params.id,
      customer: req.user._id
    }).populate("product", "name slug").populate("answeredBy", "name");
    if (!question) throw new ApiError(404, "Question not found");
    res.json({ success: true, data: question });
  })
);

// --- Reviews: product review detail ---
customerRoutes.get(
  "/reviews/:id",
  asyncHandler(async (req, res) => {
    const review = await Review.findOne({
      _id: req.params.id,
      customer: req.user._id,
      status: { $ne: "Deleted" }
    }).populate("product", "name slug");
    if (!review) throw new ApiError(404, "Review not found");
    res.json({ success: true, data: review });
  })
);

// --- Complaints: update status (reopen/cancel by customer) ---
customerRoutes.patch(
  "/complaints/:id",
  asyncHandler(async (req, res) => {
    const complaint = await ComplaintReturn.findOne({ _id: req.params.id, customer: req.user._id });
    if (!complaint) throw new ApiError(404, "Complaint not found");
    if (req.body.status !== undefined) {
      if (req.body.status !== "Reopened") throw new ApiError(400, "Customers can only reopen a resolved or rejected complaint");
      if (!["Resolved", "Rejected"].includes(complaint.status)) {
        throw new ApiError(409, "Only a resolved or rejected complaint can be reopened");
      }
      complaint.status = "Reopened";
    }
    if (req.body.message !== undefined) {
      if (!["Submitted", "Reopened"].includes(complaint.status)) {
        throw new ApiError(409, "Reopen this complaint before adding a new message");
      }
      complaint.message = optionalTextValue(req.body.message, 3000, "Complaint message");
    }
    if (req.body.status === undefined && req.body.message === undefined) throw new ApiError(400, "No complaint updates provided");
    await complaint.save();
    res.json({ success: true, data: complaint });
  })
);

async function prepareReviewCreate(req) {
  req.body.product = await visibleProductId(req.body.product);
  req.body.rating = ratingValue(req.body.rating);
  req.body.text = optionalTextValue(req.body.text, 2000, "Review");
  const assetIds = [...new Set(Array.isArray(req.body.photoAssetIds) ? req.body.photoAssetIds : [])].slice(0, 4);
  delete req.body.photoAssetIds;
  delete req.body.photos;
  if (!assetIds.length) return;

  const assets = await UploadAsset.find({
    publicId: { $in: assetIds },
    owner: req.user._id,
    purpose: "review_photo",
    access: "private",
    resourceType: "image",
    relatedId: { $exists: false }
  });
  if (assets.length !== assetIds.length) throw new ApiError(400, "One or more review photos are invalid");
  req.preparedUploadAssetIds = assets.map((asset) => asset._id);
  req.body.photos = assets.map((asset) => ({
    url: asset.url,
    publicId: asset.publicId,
    originalName: asset.originalName,
    status: "Pending"
  }));
}

async function prepareProductQuestionCreate(req) {
  req.body.product = await visibleProductId(req.body.product);
  req.body.question = requiredText(req.body.question, 2000, "Question");
  req.body.customerName = optionalTextValue(req.body.customerName || req.user.name, 120, "Customer name");
  req.body.email = optionalTextValue(req.body.email || req.user.email, 254, "Email");
}

function prepareConsultationCreate(req) {
  req.body.name = requiredText(req.body.name || req.user.name, 120, "Consultation name");
  req.body.phone = requiredText(req.body.phone || req.user.phone, 32, "Consultation phone");
  req.body.message = optionalTextValue(req.body.message, 3000, "Consultation message");
  if (req.body.preferredAt && Number.isNaN(new Date(req.body.preferredAt).getTime())) {
    throw new ApiError(400, "Consultation date is invalid");
  }
}

async function prepareComplaintCreate(req) {
  const reason = String(req.body.reason || "").trim();
  const message = String(req.body.message || "").trim();
  if (!reason || reason.length > 240) throw new ApiError(400, "Complaint reason is required and must be 240 characters or fewer");
  if (message.length > 3000) throw new ApiError(400, "Complaint message must be 3000 characters or fewer");
  req.body.reason = reason;
  req.body.message = message;

  if (req.body.order) {
    const rawOrder = String(req.body.order).trim();
    const orderFilter = /^[a-f0-9]{24}$/i.test(rawOrder) ? { _id: rawOrder } : { orderNumber: rawOrder };
    const order = await Order.findOne({ ...orderFilter, customer: req.user._id }).select("_id");
    if (!order) throw new ApiError(400, "Linked order was not found in your account");
    req.body.order = order._id;
  }

  const publicId = req.body.attachment?.publicId;
  delete req.body.attachment;
  if (!publicId) return;

  const asset = await UploadAsset.findOne({
    publicId,
    owner: req.user._id,
    purpose: "complaint_attachment",
    access: "private",
    resourceType: "image",
    relatedId: { $exists: false }
  });
  if (!asset) throw new ApiError(400, "Complaint attachment upload is invalid");
  req.preparedUploadAssetIds = [asset._id];
  req.body.attachment = {
    url: asset.url,
    publicId: asset.publicId,
    fileType: asset.format
  };
}

function mountOwnedResource(path, Model, options = {}) {
  const controller = createCrudController(Model, {
    defaultSort: "-createdAt",
    blockedFields: options.blockedFields || [],
    afterCreate: options.afterCreate
  });
  customerRoutes.get(
    path,
    asyncHandler(async (req, res) => {
      const { page, limit, skip } = getPagination(req.query);
      const ownerFilter = { customer: req.user._id, ...(options.listFilter || {}) };
      const [docs, total] = await Promise.all([
        Model.find(ownerFilter).sort("-createdAt").skip(skip).limit(limit),
        Model.countDocuments(ownerFilter)
      ]);
      res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
    })
  );
  customerRoutes.post(path, messageRateLimiter, asyncHandler(async (req, _res, next) => {
    req.body.customer = req.user._id;
    if (options.prepareCreate) await options.prepareCreate(req);
    next();
  }), controller.create);
}

function claimPreparedAssets(relatedModel) {
  return async (doc, req) => {
    const ids = req.preparedUploadAssetIds || [];
    if (!ids.length) return;
    const claim = await UploadAsset.updateMany(
      { _id: { $in: ids }, relatedId: { $exists: false } },
      { $set: { relatedModel, relatedId: doc._id } }
    );
    if (claim.modifiedCount !== ids.length) {
      await UploadAsset.updateMany(
        { _id: { $in: ids }, relatedModel, relatedId: doc._id },
        { $unset: { relatedModel: 1, relatedId: 1 } }
      );
      throw new ApiError(409, "One or more uploads were already linked. Upload a fresh file and try again.");
    }
  };
}

async function visibleProductId(productId) {
  if (!/^[a-f0-9]{24}$/i.test(String(productId || ""))) throw new ApiError(400, "Product ID is invalid");
  const product = await Product.exists({ _id: productId, isVisible: true });
  if (!product) throw new ApiError(400, "Product is not available");
  return productId;
}

function requiredText(value, maxLength, label) {
  const text = String(value || "").trim();
  if (!text) throw new ApiError(400, `${label} is required`);
  if (text.length > maxLength) throw new ApiError(400, `${label} must be ${maxLength} characters or fewer`);
  return text;
}

function optionalTextValue(value, maxLength, label) {
  const text = String(value || "").trim();
  if (text.length > maxLength) throw new ApiError(400, `${label} must be ${maxLength} characters or fewer`);
  return text;
}

function ratingValue(value) {
  const rating = Number(value);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ApiError(400, "Rating must be an integer from 1 to 5");
  return rating;
}

customerRoutes.get(
  "/wishlist",
  asyncHandler(async (req, res) => {
    const items = await Wishlist.find({ user: req.user._id }).populate({
      path: "product",
      match: { isVisible: true },
      populate: { path: "category", select: "name slug" }
    });
    const validItems = items.filter(item => item.product !== null);
    res.json({ success: true, data: validItems });
  })
);

customerRoutes.post(
  "/wishlist",
  validate(wishlistSchema),
  asyncHandler(async (req, res) => {
    const { productId } = req.validated.body;
    await visibleProductId(productId);

    const item = await Wishlist.findOneAndUpdate(
      { user: req.user._id, product: productId },
      { $setOnInsert: { user: req.user._id, product: productId } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).populate({
      path: "product",
      match: { isVisible: true },
      populate: { path: "category", select: "name slug" }
    });
    res.status(201).json({ success: true, data: item });
  })
);

customerRoutes.post(
  "/wishlist/toggle",
  validate(wishlistSchema),
  asyncHandler(async (req, res) => {
    const { productId } = req.validated.body;

    const existing = await Wishlist.findOne({ user: req.user._id, product: productId });
    if (existing) {
      await Wishlist.deleteOne({ _id: existing._id });
      res.json({ success: true, added: false, message: "Removed from wishlist" });
    } else {
      await visibleProductId(productId);
      await Wishlist.create({ user: req.user._id, product: productId });
      res.json({ success: true, added: true, message: "Added to wishlist" });
    }
  })
);

customerRoutes.get(
  "/addresses",
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: req.user.addresses || [] });
  })
);

customerRoutes.post(
  "/addresses",
  validate(addressCreateSchema),
  asyncHandler(async (req, res) => {
    if (req.user.addresses.length >= 20) throw new ApiError(400, "Address book limit reached");
    const { label, recipientName, phone, line1, line2, city, area, mapLink, notes, isDefault } = req.validated.body;
    if (isDefault) {
      req.user.addresses.forEach((addr) => {
        addr.isDefault = false;
      });
    }
    req.user.addresses.push({ label, recipientName, phone, line1, line2, city, area, mapLink: mapLink || undefined, notes, isDefault });
    await req.user.save();
    res.json({ success: true, data: req.user.addresses });
  })
);

customerRoutes.put(
  "/addresses/:id",
  validate(addressUpdateSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { label, recipientName, phone, line1, line2, city, area, mapLink, notes, isDefault } = req.validated.body;
    const address = req.user.addresses.id(id);
    if (!address) throw new ApiError(404, "Address not found");

    if (isDefault) {
      req.user.addresses.forEach((addr) => {
        if (String(addr._id) !== id) addr.isDefault = false;
      });
    }

    address.label = label !== undefined ? label : address.label;
    address.recipientName = recipientName !== undefined ? recipientName : address.recipientName;
    address.phone = phone !== undefined ? phone : address.phone;
    address.line1 = line1 !== undefined ? line1 : address.line1;
    address.line2 = line2 !== undefined ? line2 : address.line2;
    address.city = city !== undefined ? city : address.city;
    address.area = area !== undefined ? area : address.area;
    address.mapLink = mapLink !== undefined ? (mapLink || undefined) : address.mapLink;
    address.notes = notes !== undefined ? notes : address.notes;
    address.isDefault = isDefault !== undefined ? isDefault : address.isDefault;

    await req.user.save();
    res.json({ success: true, data: req.user.addresses });
  })
);

customerRoutes.delete(
  "/addresses/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const address = req.user.addresses.id(id);
    if (!address) throw new ApiError(404, "Address not found");

    req.user.addresses.pull({ _id: id });
    await req.user.save();
    res.json({ success: true, data: req.user.addresses });
  })
);

// --- Push Notification Subscriptions ---
customerRoutes.get(
  "/push/vapid-key",
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: { publicKey: vapidPublicKey || "" } });
  })
);

customerRoutes.post(
  "/push/subscribe",
  validate(pushSubscriptionSchema),
  asyncHandler(async (req, res) => {
    const { subscription } = req.validated.body;

    const user = await User.findById(req.user._id);
    if (!user) throw new ApiError(404, "User not found");

    // Prevent duplicates
    const exists = user.pushSubscriptions.some(
      (sub) => sub.endpoint === subscription.endpoint
    );
    if (!exists) {
      if (user.pushSubscriptions.length >= 10) throw new ApiError(400, "Push subscription limit reached");
      user.pushSubscriptions.push(subscription);
      await user.save();
    }

    res.json({ success: true, message: "Subscription registered" });
  })
);

customerRoutes.post(
  "/push/unsubscribe",
  validate(pushUnsubscribeSchema),
  asyncHandler(async (req, res) => {
    const { endpoint } = req.validated.body;

    const user = await User.findById(req.user._id);
    if (!user) throw new ApiError(404, "User not found");

    user.pushSubscriptions = user.pushSubscriptions.filter(
      (sub) => sub.endpoint !== endpoint
    );
    await user.save();

    res.json({ success: true, message: "Subscription unregistered" });
  })
);

customerRoutes.post(
  "/push/native/subscribe",
  validate(nativePushSubscribeSchema),
  asyncHandler(async (req, res) => {
    const { token, platform, deviceName } = req.validated.body;
    const user = await User.findById(req.user._id).select("+nativePushTokens");
    if (!user) throw new ApiError(404, "User not found");

    const exists = user.nativePushTokens.some((item) => item.token === token);
    if (!exists) {
      if (user.nativePushTokens.length >= 10) throw new ApiError(400, "Native push token limit reached");
      user.nativePushTokens.push({ token, platform, deviceName, registeredAt: new Date() });
      await user.save();
    }

    res.json({ success: true, message: "Native push token registered" });
  })
);

customerRoutes.post(
  "/push/native/unsubscribe",
  validate(nativePushUnsubscribeSchema),
  asyncHandler(async (req, res) => {
    const { token } = req.validated.body;
    const user = await User.findById(req.user._id).select("+nativePushTokens");
    if (!user) throw new ApiError(404, "User not found");

    user.nativePushTokens = user.nativePushTokens.filter((item) => item.token !== token);
    await user.save();
    res.json({ success: true, message: "Native push token unregistered" });
  })
);

// Mount domain sub-routers (Cart & GDPR Privacy Lifecycles)
customerRoutes.use("/cart", customerCartRoutes);
customerRoutes.use("/", customerPrivacyRoutes);
