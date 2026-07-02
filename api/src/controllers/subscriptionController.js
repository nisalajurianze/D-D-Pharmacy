import { z } from "zod";
import { MedicineSubscription } from "../models/MedicineSubscription.js";
import { createNotification } from "../services/notificationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { Branch } from "../models/Branch.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";

const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const reviewMedicineSubscriptionSchema = z.object({
  status: z.enum(["Pending Pharmacist Review", "Active", "Paused", "Cancelled", "Rejected"]).optional(),
  pharmacistNotes: z.string().trim().max(1500).optional(),
  assignedTo: z.union([objectIdSchema, z.literal("")]).optional(),
  nextReviewAt: z.union([
    z.string().trim().max(40).refine((value) => !Number.isNaN(new Date(value).getTime()), "Enter a valid next review date"),
    z.literal("")
  ]).optional(),
  note: z.string().trim().max(500).optional()
}).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one recurring-request update");

export const createMedicineSubscriptionSchema = z.object({
  body: z.object({
    items: z.array(z.object({
      product: objectIdSchema.optional(),
      variantId: objectIdSchema.optional(),
      productName: z.string().trim().min(2).max(140),
      quantity: z.number().int().min(1).max(30).optional(),
      notes: z.string().trim().max(500).optional()
    }).strict().refine((item) => !item.variantId || item.product, {
      message: "Select a product before selecting a product pack",
      path: ["variantId"]
    })).min(1).max(12),
    branch: objectIdSchema.optional(),
    cadence: z.enum(["Every 30 days", "Every 60 days", "Every 90 days"]).optional(),
    fulfillmentMethod: z.enum(["Delivery", "Store Pickup"]).optional(),
    deliveryAddress: z.string().trim().max(500).optional()
  }).strict().superRefine((body, ctx) => {
    if (body.fulfillmentMethod !== "Store Pickup" && !body.deliveryAddress) {
      ctx.addIssue({ code: "custom", path: ["deliveryAddress"], message: "Delivery address is required for delivery plans" });
    }
  })
});

export const listMyMedicineSubscriptions = asyncHandler(async (req, res) => {
  const docs = await MedicineSubscription.find({ customer: req.user._id })
    .populate("branch", "name code")
    .populate("items.product", "name slug images")
    .sort("-createdAt");
  res.json({ success: true, data: docs });
});

export const createMedicineSubscription = asyncHandler(async (req, res) => {
  const data = req.validated.body;
  if (data.branch && !(await Branch.exists({ _id: data.branch, status: "Active" }))) {
    throw new ApiError(400, "Selected branch is not available");
  }
  for (const item of data.items) {
    if (!item.product) continue;
    const product = await Product.findOne({ _id: item.product, isVisible: true }).select("variants");
    if (!product) throw new ApiError(400, "One or more selected products are not available");
    if (product.variants?.length && !item.variantId) {
      throw new ApiError(400, "Select a product pack for every pack-based recurring medicine request");
    }
    if (item.variantId && !product.variants?.id(item.variantId)) {
      throw new ApiError(400, "One or more selected product packs are not available");
    }
  }
  const subscription = await MedicineSubscription.create({
    ...data,
    customer: req.user._id,
    status: "Pending Pharmacist Review",
    statusTimeline: [{
      status: "Pending Pharmacist Review",
      note: "Customer requested a recurring medicine plan. Human pharmacist review is required."
    }]
  });

  await createNotification({
    audience: "Admin",
    type: "medicine_subscription_review",
    title: "Recurring medicine request",
    message: `${req.user.name} submitted a recurring medicine request for pharmacist review.`,
    relatedModel: "MedicineSubscription",
    relatedId: subscription._id
  });

  res.status(201).json({ success: true, data: subscription });
});

export const cancelMyMedicineSubscription = asyncHandler(async (req, res) => {
  const subscription = await MedicineSubscription.findOne({ _id: req.params.id, customer: req.user._id });
  if (!subscription) throw new ApiError(404, "Recurring medicine request not found");
  if (subscription.status === "Cancelled") throw new ApiError(400, "Recurring medicine request is already cancelled");
  subscription.status = "Cancelled";
  subscription.statusTimeline.push({ status: "Cancelled", note: "Cancelled by customer", changedBy: req.user._id });
  await subscription.save();
  res.json({ success: true, data: subscription });
});

export const reviewMedicineSubscription = asyncHandler(async (req, res) => {
  const subscription = await MedicineSubscription.findById(req.params.id).populate("customer", "name email phone");
  if (!subscription) throw new ApiError(404, "Recurring medicine request not found");

  const parsed = reviewMedicineSubscriptionSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Enter a valid recurring-request update", parsed.error.flatten());
  const update = parsed.data;
  if (update.assignedTo && !(await User.exists({
    _id: update.assignedTo,
    status: "Active",
    role: { $in: ["Super Admin", "Admin", "Pharmacist / Staff"] }
  }))) {
    throw new ApiError(400, "Assign recurring requests to an active pharmacy staff member");
  }
  if (update.status) subscription.status = update.status;
  if (update.pharmacistNotes !== undefined) subscription.pharmacistNotes = update.pharmacistNotes;
  if (update.assignedTo !== undefined) subscription.assignedTo = update.assignedTo || undefined;
  if (update.nextReviewAt !== undefined) subscription.nextReviewAt = update.nextReviewAt ? new Date(update.nextReviewAt) : undefined;
  if (update.status) {
    subscription.statusTimeline.push({ status: update.status, note: update.note || "Updated after pharmacist review", changedBy: req.user._id });
  }
  await subscription.save();

  if (subscription.customer) {
    await createNotification({
      recipient: subscription.customer._id,
      type: "medicine_subscription_updated",
      title: "Recurring medicine request updated",
      message: `Your recurring medicine request is now ${subscription.status}.`,
      relatedModel: "MedicineSubscription",
      relatedId: subscription._id,
      email: subscription.customer.email,
      phone: subscription.customer.phone
    });
  }

  res.json({ success: true, data: subscription });
});
