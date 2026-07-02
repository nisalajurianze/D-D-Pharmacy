import crypto from "node:crypto";
import { z } from "zod";
import { Coupon } from "../models/Coupon.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { Cart } from "../models/Cart.js";
import { StockMovement } from "../models/StockMovement.js";
import { PrescriptionRequest } from "../models/PrescriptionRequest.js";
import { createNotification } from "../services/notificationService.js";
import { buildVerifiedInvoice } from "../services/invoiceService.js";
import { createPaymentGatewaySession } from "../services/paymentGatewayService.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { buildTextSearch } from "../utils/search.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { env } from "../config/env.js";
import { getStockStatus } from "../utils/stock.js";
import { BranchSetting, DeliverySetting, LoyaltySetting } from "../models/Settings.js";
import { User } from "../models/User.js";
import { orderStatuses } from "../constants/enums.js";
import { Branch } from "../models/Branch.js";
import { BranchInventory } from "../models/BranchInventory.js";
import { withProductionTransaction } from "../utils/mongoTransaction.js";
import { dispatchCourierOrder, refreshCourierOrder } from "../services/courierService.js";

const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const optionalText = (maxLength) => z.string().trim().max(maxLength).optional();
const paymentMethodSchema = z.enum(["Bank Transfer", "Payment Gateway", "Store Pickup", "Cash"]);
const storefrontPaymentMethodSchema = z.enum(["Bank Transfer", "Payment Gateway", "Store Pickup"]);
const guestPaymentMethodSchema = z.enum(["Bank Transfer", "Store Pickup"]);
const orderStatusTransitions = {
  Pending: ["Under Review", "Confirmed", "Cancelled"],
  "Under Review": ["Confirmed", "Cancelled"],
  Confirmed: ["Ready for Pickup", "Out for Delivery", "Completed", "Cancelled"],
  "Ready for Pickup": ["Completed", "Cancelled"],
  "Out for Delivery": ["Completed"],
  Completed: [],
  Cancelled: []
};
const checkoutBodySchema = z.object({
    items: z.array(z.object({ product: objectIdSchema, variantId: objectIdSchema.optional(), quantity: z.number().int().min(1).max(100) }).strict()).min(1).max(60),
    fulfillmentMethod: z.enum(["Delivery", "Store Pickup"]),
    delivery: z.object({
      address: optionalText(500),
      notes: optionalText(500),
      city: optionalText(120),
      area: optionalText(120),
      preferredSlot: optionalText(120),
      etaText: optionalText(160),
      deliveryFee: z.number().min(0).optional()
    }).strict().optional(),
    pickup: z.object({
      personName: optionalText(120),
      phone: optionalText(32),
      preferredAt: optionalText(80),
      instructions: optionalText(500)
    }).strict().optional(),
    paymentMethod: paymentMethodSchema.default("Bank Transfer"),
    couponCode: optionalText(80),
    customerNotes: optionalText(1000),
    loyaltyPointsRedeemed: z.number().int().min(0).optional(),
    branch: objectIdSchema.optional()
  }).strict();

export const checkoutSchema = z.object({
  body: checkoutBodySchema.extend({
    paymentMethod: storefrontPaymentMethodSchema.default("Bank Transfer")
  })
});

export const guestCheckoutSchema = z.object({
  body: checkoutBodySchema.extend({
    paymentMethod: guestPaymentMethodSchema.default("Bank Transfer"),
    customerName: z.string().trim().min(2).max(120),
    customerEmail: z.string().trim().email().max(254),
    customerPhone: z.string().trim().min(5).max(32)
  })
});

export const manualOrderSchema = z.object({
  body: checkoutBodySchema.extend({
    customer: objectIdSchema.optional(),
    customerName: optionalText(120),
    customerEmail: z.string().trim().email().max(254).optional().or(z.literal("")),
    customerPhone: optionalText(32),
    prescriptionRequest: objectIdSchema.optional(),
    status: z.enum(["Pending", "Under Review", "Confirmed"]).optional()
  })
});

export const cancelOrderSchema = z.object({
  body: z.object({
    note: optionalText(500)
  }).strict()
});

export const requestOrderEditSchema = z.object({
  body: z.object({
    message: z.string().trim().min(5).max(1000),
    requestedFields: z.array(z.string().trim().min(1).max(120)).max(20).optional()
  }).strict()
});

export const updateOrderStatusSchema = z.object({
  body: z.object({
    status: z.enum(orderStatuses).optional(),
    assignedTo: objectIdSchema.optional(),
    adminNote: optionalText(1500),
    note: optionalText(500)
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one order update")
});

export const submitPaymentReceiptSchema = z.object({
  body: z.object({
    publicId: z.string().trim().min(1).max(300),
    fileType: optionalText(120)
  }).strict()
});

export const verifyPaymentSchema = z.object({
  body: z.object({
    status: z.enum(["Approved", "Rejected"]),
    notes: optionalText(1000)
  }).strict()
});

export const listOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = req.user.role === "Customer" ? { customer: req.user._id } : {};

  for (const field of ["status", "fulfillmentMethod"]) {
    if (req.query[field]) filters[field] = req.query[field];
  }
  if (req.query.paymentStatus) filters["payment.status"] = req.query.paymentStatus;
  if (req.query.paymentMethod) filters["payment.method"] = req.query.paymentMethod;
  if (req.user.role !== "Customer" && req.query.customer) filters.customer = req.query.customer;
  if (req.query.from || req.query.to) {
    filters.createdAt = dateRange(req.query);
  }
  Object.assign(filters, buildTextSearch(req.query.search, ["orderNumber", "customerSnapshot.name", "customerSnapshot.phone"]));

  const [docs, total] = await Promise.all([
    Order.find(filters).populate("customer", "name email phone").sort("-createdAt").skip(skip).limit(limit),
    Order.countDocuments(filters)
  ]);

  res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate("customer assignedTo", "name email phone role");
  if (!order) throw new ApiError(404, "Order not found");
  if (req.user.role === "Customer" && String(order.customer?._id) !== String(req.user._id)) {
    throw new ApiError(403, "You cannot view this order");
  }
  res.json({ success: true, data: order });
});

export const dispatchOrderToCourier = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  res.json({ success: true, data: await dispatchCourierOrder(order) });
});

export const refreshOrderCourierTracking = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  res.json({ success: true, data: await refreshCourierOrder(order) });
});

function dateRange(query) {
  const range = {};
  if (query.from) range.$gte = validDate(query.from, "from");
  if (query.to) range.$lte = validDate(query.to, "to");
  if (range.$gte && range.$lte && range.$gte > range.$lte) {
    throw new ApiError(400, "from date must be before to date");
  }
  return range;
}

function validDate(value, label) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, `Invalid ${label} date`);
  return date;
}

export const cancelOrder = asyncHandler(async (req, res) => {
  let previousStatus;
  const order = await withProductionTransaction(async () => {
    const existingOrder = await Order.findById(req.params.id).populate("customer", "email name phone");
    if (!existingOrder) throw new ApiError(404, "Order not found");
    if (req.user.role === "Customer" && String(existingOrder.customer?._id || existingOrder.customer) !== String(req.user._id)) {
      throw new ApiError(403, "You cannot cancel this order");
    }

    const cancellableStatuses = ["Pending", "Under Review", "Confirmed"];
    if (!cancellableStatuses.includes(existingOrder.status)) {
      throw new ApiError(400, "This order can no longer be cancelled online. Please contact pharmacy support.");
    }
    if (req.user.role === "Customer" && existingOrder.payment?.status === "Paid") {
      throw new ApiError(400, "Paid orders require pharmacy support review before cancellation.");
    }

    previousStatus = existingOrder.status;
    const refundReviewNote = existingOrder.payment?.status === "Paid" ? " Paid order requires manual refund review." : "";
    const note = String((req.validated.body.note || (req.user.role === "Customer" ? "Cancelled by customer before dispatch" : "Cancelled by admin")) + refundReviewNote)
      .trim()
      .slice(0, 500);
    const cancelledOrder = await Order.findOneAndUpdate(
      { _id: existingOrder._id, status: previousStatus },
      {
        $set: { status: "Cancelled" },
        $push: { statusTimeline: { status: "Cancelled", note, changedBy: req.user._id } }
      },
      { new: true, runValidators: true }
    ).populate("customer", "email name phone");
    if (!cancelledOrder) throw new ApiError(409, "Order status changed while cancelling. Refresh and try again.");

    if (cancelledOrder.payment?.status && !["Paid", "Refunded"].includes(cancelledOrder.payment.status)) {
      cancelledOrder.payment.status = "Cancelled";
    }
    if (cancelledOrder.loyaltyPointsRedeemed > 0 && cancelledOrder.customer?._id) {
      await User.findByIdAndUpdate(cancelledOrder.customer._id, { $inc: { loyaltyPoints: cancelledOrder.loyaltyPointsRedeemed } });
    }
    if (cancelledOrder.coupon?.code) {
      await Coupon.updateOne({ code: cancelledOrder.coupon.code, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
    }

    await cancelledOrder.save();
    await restockReservedOrderItems(cancelledOrder, req.user._id, `Cancelled order ${cancelledOrder.orderNumber}`);
    return cancelledOrder;
  });

  if (order.customer?._id) {
    await createNotification({
      recipient: order.customer._id,
      type: "order_cancelled",
      title: "Order cancelled",
      message: `Order ${order.orderNumber} was cancelled from ${previousStatus}.`,
      relatedModel: "Order",
      relatedId: order._id,
      email: order.customer.email,
      phone: order.customer.phone
    });
  }

  res.json({ success: true, data: order });
});

export const requestOrderEdit = asyncHandler(async (req, res) => {
  if (req.user.role !== "Customer") {
    throw new ApiError(403, "Only customers can request order edits");
  }
  const order = await Order.findOne({ _id: req.params.id, customer: req.user._id }).populate("customer", "email name phone");
  if (!order) throw new ApiError(404, "Order not found");
  const editableStatuses = ["Pending", "Under Review", "Confirmed"];
  if (!editableStatuses.includes(order.status)) {
    throw new ApiError(400, "This order can no longer be edited online. Please contact pharmacy support.");
  }
  if (order.customerEditRequests?.some((request) => request.status === "Pending")) {
    throw new ApiError(409, "An order edit request is already pending staff review");
  }

  const requestedFields = [...new Set(req.validated.body.requestedFields || [])];
  order.customerEditRequests.push({
    message: req.validated.body.message,
    requestedFields,
    status: "Pending"
  });
  order.statusTimeline.push({
    status: "Edit Requested",
    note: req.validated.body.message,
    changedBy: req.user._id
  });
  order.adminNotes.push({
    note: `Customer edit request: ${req.validated.body.message}`,
    createdBy: req.user._id
  });
  await order.save();

  await createNotification({
    audience: "Admin",
    type: "order_edit_request",
    title: "Customer requested an order edit",
    message: `${order.orderNumber}: ${req.validated.body.message.substring(0, 180)}`,
    relatedModel: "Order",
    relatedId: order._id,
    link: `/admin/orders?search=${encodeURIComponent(order.orderNumber)}`
  });

  res.json({ success: true, data: order });
});

export const reorderItems = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  if (req.user.role === "Customer" && String(order.customer) !== String(req.user._id)) {
    throw new ApiError(403, "You cannot reorder this order");
  }

  const productIds = order.items.map((item) => item.product).filter(Boolean);
  const products = await Product.find({ _id: { $in: productIds }, isVisible: true, stockQuantity: { $gt: 0 } })
    .populate("category", "name slug");
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  const selectedBranch = await resolveCheckoutBranch(req.user.selectedBranch);
  const branchInventoryRows = selectedBranch
    ? await BranchInventory.find({ product: { $in: productIds } }).lean()
    : [];
  const configuredBranchInventoryKeys = new Set(
    branchInventoryRows.map((row) => branchInventoryKey(row.product, row.variantId))
  );
  const selectedBranchInventory = new Map(
    branchInventoryRows
      .filter((row) => String(row.branch) === String(selectedBranch))
      .map((row) => [branchInventoryKey(row.product, row.variantId), row])
  );
  const cartItems = [];

  let cart = await Cart.findOne({ customer: req.user._id });
  if (!cart) cart = new Cart({ customer: req.user._id, items: [] });

  for (const item of order.items) {
    const product = productMap.get(String(item.product));
    if (!product) continue;
    const variant = item.variantId ? product.variants?.id(item.variantId) : null;
    if (item.variantId && !variant) continue;
    const inventoryKey = branchInventoryKey(product._id, variant?._id);
    const branchInventory = selectedBranchInventory.get(inventoryKey);
    if (selectedBranch && configuredBranchInventoryKeys.has(inventoryKey) && !branchInventory) continue;
    const globalAvailableStock = variant ? variant.stockQuantity : product.stockQuantity;
    const availableStock = branchInventory
      ? Math.min(globalAvailableStock, branchInventory.stockQuantity)
      : globalAvailableStock;
    const quantity = Math.min(item.quantity, availableStock);
    if (!quantity) continue;
    const availableStockStatus = getStockStatus(availableStock, product.lowStockThreshold);
    const existing = cart.items.find((cartItem) => (
      String(cartItem.product) === String(product._id)
      && String(cartItem.variantId || "") === String(variant?._id || "")
    ));
    if (existing) existing.quantity = Math.min(existing.quantity + quantity, availableStock);
    else cart.items.push({ product: product._id, variantId: variant?._id, quantity });

    cartItems.push({
      _id: product._id,
      name: product.name,
      slug: product.slug,
      price: variant?.price ?? product.price,
      compareAtPrice: variant?.compareAtPrice ?? product.compareAtPrice,
      stockStatus: availableStockStatus,
      stockQuantity: availableStock,
      isPrescriptionRequired: product.isPrescriptionRequired,
      category: product.category,
      images: product.images,
      selectedVariant: variant ? {
        _id: variant._id,
        label: variant.label,
        sku: variant.sku,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        stockQuantity: availableStock,
        stockStatus: availableStockStatus
      } : undefined,
      quantity
    });
  }

  await cart.save();

  res.json({
    success: true,
    data: {
      items: cartItems,
      skipped: order.items.length - cartItems.length
    }
  });
});

export const createCheckoutOrder = asyncHandler(async (req, res) => {
  if (!req.user.emailVerifiedAt) {
    throw new ApiError(403, "Verify your email before checkout. You can resend the verification email from Profile settings.");
  }
  const order = await withProductionTransaction(async () => {
    const createdOrder = await buildOrderFromPayload(req.body, req.user);
    await saveAndReserveInventory(createdOrder);
    return createdOrder;
  });

  await createNotification({
    recipient: req.user._id,
    audience: "Customer",
    type: "order_created",
    title: "Order received",
    message: `Your order ${order.orderNumber} was received and is ${order.status.toLowerCase()}.`,
    relatedModel: "Order",
    relatedId: order._id,
    email: req.user.email,
    phone: req.user.phone
  });

  res.status(201).json({ success: true, data: order });
});

export const createGuestCheckoutOrder = asyncHandler(async (req, res) => {
  const { customerName, customerEmail, customerPhone } = req.body;
  if (!customerName || !customerEmail || !customerPhone) {
    throw new ApiError(400, "Guest checkout requires name, email, and phone");
  }

  const order = await withProductionTransaction(async () => {
    const createdOrder = await buildOrderFromPayload(
      {
        ...req.body,
        paymentMethod: req.body.paymentMethod || "Bank Transfer",
        customerName,
        customerEmail,
        customerPhone
      },
      null
    );
    createdOrder.customerNotes = `${createdOrder.customerNotes || ""}`.trim();
    createdOrder.statusTimeline.push({ status: createdOrder.status, note: "Guest checkout order created" });
    await saveAndReserveInventory(createdOrder);
    return createdOrder;
  });

  await createNotification({
    audience: "Admin",
    type: "guest_order_created",
    title: "Guest checkout order",
    message: `Guest order ${order.orderNumber} was created by ${customerName}.`,
    relatedModel: "Order",
    relatedId: order._id
  });

  res.status(201).json({ success: true, data: order });
});

export const lookupGuestOrder = asyncHandler(async (req, res) => {
  const email = String(req.query.email || "").trim().toLowerCase().slice(0, 254);
  const orderNumber = String(req.query.orderNumber || "").trim().toUpperCase().slice(0, 80);
  if (!email || !orderNumber) throw new ApiError(400, "Email and order number are required");

  const order = await Order.findOne({
    orderNumber,
    "customerSnapshot.email": email
  }).select("orderNumber status fulfillmentMethod delivery pickup items subtotal discountTotal deliveryFee total payment.status payment.method verifiedInvoice.available createdAt updatedAt statusTimeline customerSnapshot");
  if (!order) throw new ApiError(404, "Order not found");

  res.json({ success: true, data: order });
});

export const createManualOrder = asyncHandler(async (req, res) => {
  if (!Array.isArray(req.body.items) || req.body.items.length === 0) {
    throw new ApiError(400, "Manual orders require at least one product item");
  }
  if (!req.body.fulfillmentMethod) {
    throw new ApiError(400, "Manual orders require a fulfillment method");
  }
  if (!req.body.customer && !req.body.customerName && !req.body.customerPhone) {
    throw new ApiError(400, "Manual orders require an existing customer or customer contact details");
  }

  const order = await withProductionTransaction(async () => {
    const customer = req.body.customer || null;
    const customerId = typeof customer === "object" ? customer?._id : customer;
    const customerDoc = customerId ? await User.findOne({ _id: customerId, role: "Customer" }) : null;
    if (customerId && !customerDoc) throw new ApiError(400, "Selected customer account was not found");
    const linkedPrescription = req.body.prescriptionRequest
      ? await PrescriptionRequest.findOne({
          _id: req.body.prescriptionRequest,
          linkedOrder: { $exists: false },
          status: { $nin: ["Completed", "Rejected/Closed"] }
        })
      : null;
    if (req.body.prescriptionRequest && !linkedPrescription) {
      throw new ApiError(400, "Prescription request is not available for order creation");
    }
    const createdOrder = await buildOrderFromPayload(
      {
        ...req.body,
        paymentMethod: req.body.paymentMethod || "Bank Transfer"
      },
      customerDoc,
      { allowCash: true }
    );
    createdOrder.createdByAdmin = true;
    createdOrder.status = req.body.status || "Under Review";
    createdOrder.statusTimeline.push({ status: createdOrder.status, note: "Manual order created", changedBy: req.user._id });
    await saveAndReserveInventory(createdOrder, req.user._id);

    if (linkedPrescription) {
      await PrescriptionRequest.findByIdAndUpdate(linkedPrescription._id, {
        linkedOrder: createdOrder._id,
        status: "Order Created"
      });
    }
    return createdOrder;
  });

  res.status(201).json({ success: true, data: order });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await withProductionTransaction(() => applyOrderStatusUpdate(req));

  if (order.customer) {
    await createNotification({
      recipient: order.customer._id,
      type: "order_status_updated",
      title: "Order status updated",
      message: `Order ${order.orderNumber} is now ${order.status}.`,
      relatedModel: "Order",
      relatedId: order._id,
      email: order.customer.email,
      phone: order.customer.phone
    });
  }

  res.json({ success: true, data: order });
});

async function applyOrderStatusUpdate(req) {
  const order = await Order.findById(req.params.id).populate("customer", "email name phone");
  if (!order) throw new ApiError(404, "Order not found");

  const oldStatus = order.status;
  const body = req.validated.body;
  const newStatus = body.status || order.status;
  if (!orderStatuses.includes(newStatus)) throw new ApiError(400, "Invalid order status");
  if (oldStatus !== newStatus && !orderStatusTransitions[oldStatus]?.includes(newStatus)) {
    throw new ApiError(400, `Order cannot move from ${oldStatus} to ${newStatus}`);
  }
  if (body.assignedTo) {
    const assignee = await User.exists({
      _id: body.assignedTo,
      role: { $in: ["Super Admin", "Admin", "Pharmacist / Staff"] },
      status: "Active"
    });
    if (!assignee) throw new ApiError(400, "Order assignee must be an active pharmacy staff account");
  }
  if (oldStatus !== newStatus) {
    const transitionClaim = await Order.updateOne(
      { _id: order._id, status: oldStatus },
      { $set: { status: newStatus } }
    );
    if (!transitionClaim.modifiedCount) {
      throw new ApiError(409, "Order status changed while updating. Refresh and try again.");
    }
  }

  order.status = newStatus;
  order.assignedTo = body.assignedTo || order.assignedTo;
  const adminNote = body.adminNote || "";
  const timelineNote = body.note || "";
  if (adminNote) order.adminNotes.push({ note: adminNote, createdBy: req.user._id });
  order.statusTimeline.push({ status: order.status, note: timelineNote, changedBy: req.user._id });

  // Handle loyalty points changes if status transitioned
  if (oldStatus !== newStatus && order.customer) {
    if (newStatus === "Cancelled") {
      if (order.payment?.status === "Paid") {
        order.statusTimeline.push({
          status: "Cancelled",
          note: "Paid order requires manual refund review.",
          changedBy: req.user._id
        });
      }
      // Refund redeemed points
      if (order.loyaltyPointsRedeemed > 0) {
        await User.findByIdAndUpdate(order.customer._id, {
          $inc: { loyaltyPoints: order.loyaltyPointsRedeemed }
        });
      }
      if (order.coupon?.code) {
        await Coupon.updateOne({ code: order.coupon.code, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
      }
      if (order.payment?.status && !["Paid", "Refunded"].includes(order.payment.status)) {
        order.payment.status = "Cancelled";
      }
    } else if (newStatus === "Completed" && oldStatus !== "Completed" && order.loyaltyPointsEarned <= 0) {
      // Earn loyalty points
      const loyaltySetting = await LoyaltySetting.findOne({ key: "default" });
      if (loyaltySetting && loyaltySetting.enabled) {
        const pointsEarned = Math.floor(order.total * (loyaltySetting.earnPointsPerCurrency || 0.05));
      if (pointsEarned > 0) {
        order.loyaltyPointsEarned = pointsEarned;
        await User.findByIdAndUpdate(order.customer._id, {
          $inc: { loyaltyPoints: pointsEarned }
        });
      }
      const customerDoc = await User.findById(order.customer._id).select("referredBy referralRewardedAt");
      if (customerDoc?.referredBy && !customerDoc.referralRewardedAt) {
        await User.findByIdAndUpdate(customerDoc.referredBy, { $inc: { loyaltyPoints: 100 } });
        customerDoc.referralRewardedAt = new Date();
        await customerDoc.save();
      }
    }
  }
  }

  await order.save();
  if (oldStatus !== "Cancelled" && newStatus === "Cancelled") {
    await restockReservedOrderItems(order, req.user._id, `Cancelled order ${order.orderNumber}`);
  }
  return order;
}

export const submitPaymentReceipt = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  if (req.user.role === "Customer" && String(order.customer) !== String(req.user._id)) {
    throw new ApiError(403, "You cannot submit a receipt for this order");
  }
  if (["Cancelled", "Completed"].includes(order.status)) {
    throw new ApiError(400, `Receipts cannot be submitted for ${order.status.toLowerCase()} orders`);
  }
  if (order.payment?.method !== "Bank Transfer") {
    throw new ApiError(400, "Receipts can only be submitted for bank transfer orders");
  }

  const { publicId, fileType } = req.validated.body;

  const { UploadAsset } = await import("../models/UploadAsset.js");
  const asset = await UploadAsset.findOne({ publicId });
  if (!asset) {
    throw new ApiError(400, "Upload asset not found -- please upload the receipt first");
  }

  if (!asset.owner || String(asset.owner) !== String(req.user._id)) {
    throw new ApiError(403, "This upload asset does not belong to you");
  }

  if (asset.purpose !== "payment_receipt") {
    throw new ApiError(400, "Invalid asset purpose");
  }
  if (asset.access !== "private") {
    throw new ApiError(400, "Payment receipts must use private upload storage");
  }
  if (asset.relatedId && String(asset.relatedId) !== String(order._id)) {
    throw new ApiError(400, "This receipt upload is already linked to another order");
  }

  const alreadyLinkedToOrder = asset.relatedId && String(asset.relatedId) === String(order._id);
  const claim = await UploadAsset.updateOne(
    {
      _id: asset._id,
      $or: [
        { relatedId: { $exists: false } },
        { relatedId: order._id }
      ]
    },
    { $set: { relatedModel: "Order", relatedId: order._id } }
  );
  if (!claim.matchedCount) {
    throw new ApiError(409, "This receipt upload was linked to another order. Upload a fresh receipt and try again.");
  }

  order.payment.status = "Payment Submitted";
  order.payment.receipt = {
    url: asset.url,
    publicId,
    fileType: fileType || asset.fileType || "image/jpeg",
    status: "Submitted"
  };
  try {
    await order.save();
  } catch (error) {
    if (!alreadyLinkedToOrder) {
      await UploadAsset.updateOne(
        { _id: asset._id, relatedModel: "Order", relatedId: order._id },
        { $unset: { relatedModel: 1, relatedId: 1 } }
      );
    }
    throw error;
  }
  res.json({ success: true, data: order });
});

export const createOrderPaymentSession = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate("customer", "email name phone");
  if (!order) throw new ApiError(404, "Order not found");
  if (req.user.role === "Customer" && String(order.customer?._id || order.customer) !== String(req.user._id)) {
    throw new ApiError(403, "You cannot create a payment session for this order");
  }
  if (["Cancelled", "Completed"].includes(order.status)) {
    throw new ApiError(400, `Payment sessions cannot be created for ${order.status.toLowerCase()} orders`);
  }
  if (order.payment?.method !== "Payment Gateway") {
    throw new ApiError(400, "This order is not configured for payment gateway checkout");
  }
  if (order.items.some((item) => item.requiresPrescription) && order.status === "Under Review") {
    throw new ApiError(409, "A pharmacist must approve prescription items before hosted payment checkout can start");
  }

  const session = await createPaymentGatewaySession({ order, customer: order.customer });
  order.payment.gatewaySessionId = session.sessionId;
  order.payment.status = session.checkoutUrl ? "Processing" : order.payment.status || "Processing";
  await order.save();

  res.json({ success: true, data: session });
});

export const paymentWebhook = asyncHandler(async (req, res) => {
  if (!env.PAYMENT_GATEWAY_WEBHOOK_SECRET) {
    throw new ApiError(503, "Payment webhook is not configured");
  }
  const signature = req.get("x-payment-signature") || req.get("x-webhook-signature");
  if (!safeEqual(signature, env.PAYMENT_GATEWAY_WEBHOOK_SECRET)) {
    throw new ApiError(401, "Invalid payment webhook signature");
  }

  const sessionId = req.body?.sessionId || req.body?.id;
  const status = String(req.body?.status || "").toLowerCase();
  if (!sessionId) throw new ApiError(400, "Payment session id is required");

  const order = await Order.findOne({ "payment.gatewaySessionId": sessionId });
  if (!order) throw new ApiError(404, "Payment session not found");

  if (["paid", "success", "completed"].includes(status)) {
    if (order.payment.status === "Paid") {
      return res.json({ success: true, data: { orderNumber: order.orderNumber, paymentStatus: order.payment.status } });
    }
    order.payment.status = "Paid";
    order.payment.paidAt = new Date();
    order.verifiedInvoice.available = true;
    order.verifiedInvoice.verifiedAt = new Date();
    order.statusTimeline.push({
      status: order.status,
      note: order.status === "Cancelled"
        ? "Payment gateway marked this cancelled order as paid. Manual refund review is required."
        : "Payment gateway marked this order as paid"
    });
  } else if (["failed", "cancelled", "canceled"].includes(status)) {
    if (order.payment.status === "Paid") {
      return res.json({ success: true, data: { orderNumber: order.orderNumber, paymentStatus: order.payment.status } });
    }
    order.payment.status = status.includes("cancel") ? "Cancelled" : "Failed";
    order.statusTimeline.push({ status: order.status, note: `Payment gateway marked payment as ${order.payment.status.toLowerCase()}` });
  } else {
    throw new ApiError(400, "Unsupported payment webhook status");
  }
  await order.save();

  res.json({ success: true, data: { orderNumber: order.orderNumber, paymentStatus: order.payment.status } });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate("customer", "email");
  if (!order) throw new ApiError(404, "Order not found");
  if (order.payment?.method !== "Bank Transfer" || !order.payment?.receipt?.publicId) {
    throw new ApiError(400, "A submitted bank-transfer receipt is required");
  }
  if (order.status === "Cancelled") {
    throw new ApiError(400, "Cancelled orders cannot be approved for payment. Review any transfer for a manual refund.");
  }
  const approved = req.validated.body.status === "Approved";
  if (order.payment.receipt.status === req.validated.body.status) {
    return res.json({ success: true, data: order });
  }
  order.payment.receipt.status = approved ? "Approved" : "Rejected";
  order.payment.receipt.reviewedBy = req.user._id;
  order.payment.receipt.reviewedAt = new Date();
  order.payment.receipt.notes = req.validated.body.notes;
  order.payment.status = approved ? "Paid" : "Rejected";
  order.payment.verifiedBy = approved ? req.user._id : undefined;
  order.payment.paidAt = approved ? new Date() : undefined;
  order.verifiedInvoice.available = approved;
  order.verifiedInvoice.verifiedAt = approved ? new Date() : undefined;
  await order.save();

  if (order.customer) {
    await createNotification({
      recipient: order.customer._id,
      type: approved ? "payment_approved" : "payment_rejected",
      title: approved ? "Payment approved" : "Payment rejected",
      message: `Payment for order ${order.orderNumber} was ${approved ? "approved" : "rejected"}.`,
      relatedModel: "Order",
      relatedId: order._id,
      email: order.customer.email
    });
  }

  res.json({ success: true, data: order });
});

export const getInvoice = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  if (req.user.role === "Customer" && String(order.customer) !== String(req.user._id)) {
    throw new ApiError(403, "You cannot view this invoice");
  }

  res.json({ success: true, data: await buildVerifiedInvoice(order) });
});

export const downloadInvoicePdf = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  if (req.user.role === "Customer" && String(order.customer) !== String(req.user._id)) {
    throw new ApiError(403, "You cannot access this invoice");
  }

  const { generateInvoicePdf } = await import("../services/invoicePdfService.js");
  await generateInvoicePdf(order, res);
});

export const verifyInvoicePublic = asyncHandler(async (req, res) => {
  const orderNumber = String(req.params.orderNumber || "").trim().slice(0, 80);
  if (!orderNumber) throw new ApiError(400, "Order number is required");
  const order = await Order.findOne({ orderNumber }).select("orderNumber status payment.status total createdAt");
  if (!order || order.payment.status !== "Paid") throw new ApiError(404, "Verified invoice not found");
  res.json({ success: true, data: order });
});

async function buildOrderFromPayload(payload, user, { allowCash = false } = {}) {
  if (payload.fulfillmentMethod === "Delivery" && !payload.delivery?.address?.trim()) {
    throw new ApiError(400, "A delivery address is required for delivery orders");
  }
  const [branchSetting, deliverySetting] = await Promise.all([
    BranchSetting.findOne({ key: "default" }),
    DeliverySetting.findOne({ key: "default" })
  ]);
  if (payload.fulfillmentMethod === "Delivery" && branchSetting?.deliveryMethods?.deliveryEnabled === false) {
    throw new ApiError(400, "Delivery is currently unavailable");
  }
  if (payload.fulfillmentMethod === "Store Pickup" && (
    branchSetting?.deliveryMethods?.storePickupEnabled === false ||
    deliverySetting?.storePickupAvailable === false
  )) {
    throw new ApiError(400, "Store pickup is currently unavailable");
  }
  if (!allowCash) {
    if (payload.paymentMethod === "Cash") throw new ApiError(400, "Cash payment is only available for pharmacy-created orders");
    if (payload.paymentMethod === "Store Pickup" && payload.fulfillmentMethod !== "Store Pickup") {
      throw new ApiError(400, "Pay at pickup requires store pickup fulfillment");
    }
    if (payload.paymentMethod === "Bank Transfer" && branchSetting?.paymentMethods?.bankTransferEnabled === false) {
      throw new ApiError(400, "Bank transfer is currently unavailable");
    }
    if (payload.paymentMethod === "Payment Gateway" && branchSetting?.paymentMethods?.paymentGatewayEnabled === false) {
      throw new ApiError(400, "Payment gateway checkout is currently unavailable");
    }
    if (payload.paymentMethod === "Store Pickup" && branchSetting?.paymentMethods?.storePickupPaymentEnabled === false) {
      throw new ApiError(400, "Pay at pickup is currently unavailable");
    }
  }
  const selectedBranch = await resolveCheckoutBranch(payload.branch || user?.selectedBranch);
  const productIds = payload.items.map((item) => item.product);
  const products = await Product.find({ _id: { $in: productIds }, isVisible: true });
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  const branchInventoryRows = selectedBranch
    ? await BranchInventory.find({ product: { $in: productIds } })
    : [];
  const configuredBranchInventoryKeys = new Set(
    branchInventoryRows.map((row) => branchInventoryKey(row.product, row.variantId))
  );
  const selectedBranchInventory = new Map(
    branchInventoryRows
      .filter((row) => String(row.branch) === String(selectedBranch))
      .map((row) => [branchInventoryKey(row.product, row.variantId), row])
  );

  const items = payload.items.map((item) => {
    const product = productMap.get(item.product);
    if (!product) throw new ApiError(400, "One or more products are unavailable");
    const variant = item.variantId ? product.variants?.id(item.variantId) : null;
    if (item.variantId && !variant) throw new ApiError(400, `Selected pack is unavailable for "${product.name}"`);
    if (product.variants?.length && !variant) throw new ApiError(400, `Select a pack for "${product.name}"`);
    const inventoryKey = branchInventoryKey(product._id, variant?._id);
    const branchInventory = selectedBranchInventory.get(inventoryKey);
    if (selectedBranch && configuredBranchInventoryKeys.has(inventoryKey) && !branchInventory) {
      throw new ApiError(400, `"${product.name}" is not stocked at the selected branch`);
    }
    const globalAvailableStock = variant ? variant.stockQuantity : product.stockQuantity;
    const availableStock = branchInventory
      ? Math.min(globalAvailableStock, branchInventory.stockQuantity)
      : globalAvailableStock;
    // SEC-02: Validate sufficient stock before building order
    if (availableStock < item.quantity) {
      throw new ApiError(400, `Not enough stock for "${product.name}" (${availableStock} available, ${item.quantity} requested)`);
    }
    return {
      product: product._id,
      variantId: variant?._id,
      branchInventory: branchInventory?._id,
      branchInventoryReserved: Boolean(branchInventory),
      variantLabel: variant?.label,
      variantSku: variant?.sku,
      name: variant ? `${product.name} - ${variant.label}` : product.name,
      image: product.images?.[0]?.url,
      quantity: item.quantity,
      price: variant?.price ?? product.price,
      compareAtPrice: variant?.compareAtPrice ?? product.compareAtPrice,
      discount: Math.max((variant?.compareAtPrice || variant?.price || product.compareAtPrice || product.price) - (variant?.price ?? product.price), 0),
      requiresPrescription: product.isPrescriptionRequired
    };
  });

  const hasPrescriptionItems = items.some((item) => item.requiresPrescription);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // 1. Calculate Delivery Fee dynamically
  let deliveryFee = 0;
  if (payload.fulfillmentMethod === "Delivery") {
    if (deliverySetting) {
      if (subtotal >= (deliverySetting.freeDeliveryAbove || 0) && deliverySetting.freeDeliveryAbove > 0) {
        deliveryFee = 0;
      } else {
        const areaName = payload.delivery?.area;
        const matchedArea = deliverySetting.areas?.find(
          (a) => a.name === areaName && a.active !== false
        );
        if (matchedArea) {
          deliveryFee = matchedArea.fee;
        } else {
          deliveryFee = deliverySetting.fixedDeliveryFee || 0;
        }
      }
    }
  }

  // 2. Calculate Coupon Discount
  const normalizedCouponCode = String(payload.couponCode || "").trim().toUpperCase();
  const coupon = normalizedCouponCode ? await Coupon.findOne({ code: normalizedCouponCode, active: true }) : null;
  if (payload.couponCode && !coupon) throw new ApiError(400, "Invalid coupon code");
  if (coupon) validateCouponRules(coupon, subtotal);
  const couponSubtotal = coupon ? eligibleCouponSubtotal(coupon, items, productMap) : 0;
  if (coupon && couponSubtotal <= 0) throw new ApiError(400, "Coupon is not applicable to the selected products");
  const discountTotal = coupon ? calculateCouponDiscount(coupon, couponSubtotal) : 0;

  // 3. Calculate Loyalty Points Redemption
  let loyaltyPointsRedeemed = 0;
  let loyaltyPointsDiscount = 0;
  let userDoc = null;

  if (payload.loyaltyPointsRedeemed && payload.loyaltyPointsRedeemed > 0 && user) {
    const loyaltySetting = await LoyaltySetting.findOne({ key: "default" });
    if (loyaltySetting && loyaltySetting.enabled) {
      userDoc = await User.findById(user._id);
      if (userDoc) {
        const availablePoints = userDoc.loyaltyPoints || 0;
        const pointsToRedeem = Math.min(payload.loyaltyPointsRedeemed, availablePoints);

        if (pointsToRedeem >= (loyaltySetting.minimumRedeemPoints || 0)) {
          loyaltyPointsRedeemed = pointsToRedeem;
          loyaltyPointsDiscount = pointsToRedeem * (loyaltySetting.currencyPerPoint || 1);

          // Cap discount to total after coupon
          const remainingTotal = Math.max(subtotal + deliveryFee - discountTotal, 0);
          if (loyaltyPointsDiscount > remainingTotal) {
            loyaltyPointsRedeemed = Math.floor(remainingTotal / (loyaltySetting.currencyPerPoint || 1));
            loyaltyPointsDiscount = loyaltyPointsRedeemed * (loyaltySetting.currencyPerPoint || 1);
          }

          if (loyaltyPointsRedeemed < (loyaltySetting.minimumRedeemPoints || 0)) {
            loyaltyPointsRedeemed = 0;
            loyaltyPointsDiscount = 0;
          } else {
            const reserved = await User.findOneAndUpdate(
              { _id: user._id, loyaltyPoints: { $gte: loyaltyPointsRedeemed } },
              { $inc: { loyaltyPoints: -loyaltyPointsRedeemed } },
              { new: true }
            );
            if (!reserved) throw new ApiError(409, "Loyalty point balance changed. Refresh checkout and try again.");
          }
        }
      }
    }
  }

  if (coupon) {
    const couponFilter = { _id: coupon._id, active: true };
    if (coupon.usageLimit) couponFilter.usedCount = { $lt: coupon.usageLimit };
    const reservedCoupon = await Coupon.findOneAndUpdate(couponFilter, { $inc: { usedCount: 1 } }, { new: true });
    if (!reservedCoupon) {
      if (loyaltyPointsRedeemed > 0 && user?._id) {
        await User.findByIdAndUpdate(user._id, { $inc: { loyaltyPoints: loyaltyPointsRedeemed } });
      }
      throw new ApiError(409, "Coupon usage changed. Refresh checkout and try again.");
    }
  }

  const total = Math.max(subtotal + deliveryFee - discountTotal - loyaltyPointsDiscount, 0);

  const status = hasPrescriptionItems ? "Under Review" : "Pending";
  // Collision-safe order number: timestamp + 4 random hex chars
  const randomSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const order = new Order({
    orderNumber: `RX-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`,
    customer: user?._id,
    customerSnapshot: {
      name: user?.name || payload.customerName,
      email: user?.email || payload.customerEmail,
      phone: user?.phone || payload.customerPhone
    },
    branch: selectedBranch,
    fulfillmentMethod: payload.fulfillmentMethod,
    delivery: {
      ...payload.delivery,
      deliveryFee // Override client-supplied fee with validated calculation
    },
    pickup: payload.pickup,
    items,
    coupon: coupon
      ? { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue }
      : undefined,
    subtotal,
    discountTotal,
    deliveryFee,
    total,
    status,
    payment: {
      method: payload.paymentMethod,
      status: payload.paymentMethod === "Payment Gateway" ? "Processing" : "Pending Payment"
    },
    customerNotes: payload.customerNotes,
    prescriptionRequest: payload.prescriptionRequest,
    statusTimeline: [{ status, note: hasPrescriptionItems ? "Prescription item requires admin/pharmacist review" : "Order created" }],
    loyaltyPointsEarned: 0,
    loyaltyPointsRedeemed,
    loyaltyPointsDiscount
  });

  return order;
}

function calculateCouponDiscount(coupon, subtotal) {
  return coupon.discountType === "percentage"
    ? Math.min(subtotal * (coupon.discountValue / 100), subtotal)
    : Math.min(coupon.discountValue, subtotal);
}

function validateCouponRules(coupon, subtotal) {
  if (coupon.expiresAt && coupon.expiresAt < new Date()) throw new ApiError(400, "Coupon has expired");
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) throw new ApiError(400, "Coupon usage limit reached");
  if (subtotal < coupon.minimumOrderAmount) {
    throw new ApiError(400, `Minimum order amount of Rs. ${coupon.minimumOrderAmount} is required for this coupon`);
  }
}

function eligibleCouponSubtotal(coupon, items, productMap) {
  const productIds = new Set((coupon.applicableProducts || []).map(String));
  const categoryIds = new Set((coupon.applicableCategories || []).map(String));
  if (!productIds.size && !categoryIds.size) return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return items.reduce((sum, item) => {
    const product = productMap.get(String(item.product));
    const applies = productIds.has(String(item.product)) || categoryIds.has(String(product?.category || ""));
    return applies ? sum + item.price * item.quantity : sum;
  }, 0);
}

async function saveAndReserveInventory(order, adminId = null) {
  try {
    await order.save();
    await deductStockForOrder(order, adminId);
    await markInventoryDeducted(order);
  } catch (error) {
    await discardFailedCheckout(order);
    throw error;
  }
}

/**
 * Deduct stock for each item in an order using atomic operations.
 * SEC-01: Prevents race conditions by using findOneAndUpdate with $inc and $gte constraint,
 * ensuring inventory records are never oversold under concurrent checkout events.
 */
async function deductStockForOrder(order, adminId = null) {
  const deductedItems = [];
  try {
    const movementDocs = [];

    for (const item of order.items) {
      const updatedProduct = item.variantId
        ? await Product.findOneAndUpdate(
            { _id: item.product, variants: { $elemMatch: { _id: item.variantId, stockQuantity: { $gte: item.quantity } } } },
            { $inc: { "variants.$.stockQuantity": -item.quantity, stockQuantity: -item.quantity, soldCount: item.quantity } },
            { new: true }
          )
        : await Product.findOneAndUpdate(
            { _id: item.product, stockQuantity: { $gte: item.quantity } },
            { $inc: { stockQuantity: -item.quantity, soldCount: item.quantity } },
            { new: true }
          );

      if (!updatedProduct) {
        throw new ApiError(409, `Stock changed while checking out "${item.name}". Refresh your cart and try again.`);
      }
      const deductedItem = { item, branchInventoryDeducted: false };
      deductedItems.push(deductedItem);
      updatedProduct.stockStatus = getStockStatus(updatedProduct.stockQuantity, updatedProduct.lowStockThreshold);
      const updatedVariant = item.variantId ? updatedProduct.variants.id(item.variantId) : null;
      if (updatedVariant) updatedVariant.stockStatus = getStockStatus(updatedVariant.stockQuantity, updatedProduct.lowStockThreshold);
      await updatedProduct.save();
      if (item.branchInventoryReserved) {
        await deductBranchInventoryItem(item);
        deductedItem.branchInventoryDeducted = true;
      }

      movementDocs.push({
        product: updatedProduct._id,
        variantId: item.variantId,
        branch: order.branch,
        branchInventory: item.branchInventory,
        previousStock: updatedProduct.stockQuantity + item.quantity,
        newStock: updatedProduct.stockQuantity,
        changeAmount: -item.quantity,
        reason: `Order ${order.orderNumber}`,
        admin: adminId,
        linkedOrder: order._id
      });
    }

    if (movementDocs.length > 0) {
      await StockMovement.insertMany(movementDocs);
    }
  } catch (err) {
    console.error(`Stock deduction failed for order ${order.orderNumber}:`, err.message);
    await Promise.all(deductedItems.map(({ item, branchInventoryDeducted }) => restoreDeductedItem(item, branchInventoryDeducted)));
    throw err;
  }
}

async function restoreDeductedItem(item, restoreBranchInventory = false) {
  const product = item.variantId
    ? await Product.findOneAndUpdate(
      { _id: item.product, "variants._id": item.variantId },
      { $inc: { "variants.$.stockQuantity": item.quantity, stockQuantity: item.quantity, soldCount: -item.quantity } },
      { new: true }
    )
    : await Product.findByIdAndUpdate(
      item.product,
      { $inc: { stockQuantity: item.quantity, soldCount: -item.quantity } },
      { new: true }
    );
  if (!product) return;
  product.stockStatus = getStockStatus(product.stockQuantity, product.lowStockThreshold);
  const variant = item.variantId ? product.variants.id(item.variantId) : null;
  if (variant) variant.stockStatus = getStockStatus(variant.stockQuantity, product.lowStockThreshold);
  await product.save();
  if (restoreBranchInventory && item.branchInventory) {
    await restoreBranchInventoryItem(item);
  }
}

async function discardFailedCheckout(order) {
  await order.deleteOne();
  if (order.loyaltyPointsRedeemed > 0 && order.customer) {
    await User.findByIdAndUpdate(order.customer, { $inc: { loyaltyPoints: order.loyaltyPointsRedeemed } });
  }
  if (order.coupon?.code) {
    await Coupon.updateOne({ code: order.coupon.code, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
  }
}

async function markInventoryDeducted(order) {
  order.inventoryDeducted = true;
  order.inventoryDeductedAt = new Date();
  order.inventoryRestockClaimedAt = undefined;
  order.inventoryRestockedAt = undefined;
  await order.save();
}

function shouldRestockReservedInventory(order) {
  if (order.inventoryRestockedAt) return false;
  if (order.inventoryDeducted === true) return true;
  // Orders created before inventory tracking was added already deducted online checkout stock.
  return order.inventoryDeducted == null && order.createdByAdmin !== true;
}

async function restockReservedOrderItems(order, adminId = null, reason = "Order cancelled") {
  if (!shouldRestockReservedInventory(order)) return;
  if (order.inventoryDeducted === true) {
    const claimTime = new Date();
    const claimedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        inventoryDeducted: true,
        inventoryRestockedAt: { $exists: false },
        inventoryRestockClaimedAt: { $exists: false }
      },
      { $set: { inventoryRestockClaimedAt: claimTime } },
      { new: true }
    );
    if (!claimedOrder) return;
    try {
      await restockOrderItems(claimedOrder, adminId, reason);
      const completedAt = new Date();
      await Order.updateOne(
        { _id: order._id, inventoryRestockClaimedAt: claimTime },
        {
          $set: { inventoryDeducted: false, inventoryRestockedAt: completedAt },
          $unset: { inventoryRestockClaimedAt: 1 }
        }
      );
      order.inventoryDeducted = false;
      order.inventoryRestockedAt = completedAt;
      order.inventoryRestockClaimedAt = undefined;
    } catch (error) {
      await Order.updateOne(
        { _id: order._id, inventoryRestockClaimedAt: claimTime },
        { $unset: { inventoryRestockClaimedAt: 1 } }
      );
      throw error;
    }
    return;
  }

  // Compatibility path for orders created before inventory tracking existed.
  await restockOrderItems(order, adminId, reason);
  order.inventoryDeducted = false;
  order.inventoryRestockedAt = new Date();
  await order.save();
}

async function restockOrderItems(order, adminId = null, reason = "Order cancelled") {
  const movementDocs = [];

  for (const item of order.items || []) {
    if (!item.product || !item.quantity) continue;
    const updatedProduct = item.variantId
      ? await Product.findOneAndUpdate(
          { _id: item.product, "variants._id": item.variantId },
          { $inc: { "variants.$.stockQuantity": item.quantity, stockQuantity: item.quantity } },
          { new: true }
        )
      : await Product.findByIdAndUpdate(item.product, { $inc: { stockQuantity: item.quantity } }, { new: true });
    if (!updatedProduct) continue;
    updatedProduct.stockStatus = getStockStatus(updatedProduct.stockQuantity, updatedProduct.lowStockThreshold);
    const updatedVariant = item.variantId ? updatedProduct.variants.id(item.variantId) : null;
    if (updatedVariant) updatedVariant.stockStatus = getStockStatus(updatedVariant.stockQuantity, updatedProduct.lowStockThreshold);
    await updatedProduct.save();
    if (item.branchInventoryReserved && item.branchInventory) {
      await restoreBranchInventoryItem(item);
    }
    movementDocs.push({
      product: updatedProduct._id,
      variantId: item.variantId,
      branch: order.branch,
      branchInventory: item.branchInventory,
      previousStock: Math.max(updatedProduct.stockQuantity - item.quantity, 0),
      newStock: updatedProduct.stockQuantity,
      changeAmount: item.quantity,
      reason,
      admin: adminId,
      linkedOrder: order._id
    });
  }

  if (movementDocs.length) {
    try {
      await StockMovement.insertMany(movementDocs);
    } catch (error) {
      // Inventory is already restored. Do not make a later retry restock the same items twice.
      console.error(`Stock movement log failed after restoring order ${order.orderNumber}:`, error.message);
    }
  }
}

async function deductBranchInventoryItem(item) {
  const branchInventory = await BranchInventory.findOneAndUpdate(
    { _id: item.branchInventory, stockQuantity: { $gte: item.quantity } },
    { $inc: { stockQuantity: -item.quantity } },
    { new: true }
  );
  if (!branchInventory) {
    throw new ApiError(409, `Branch stock changed while checking out "${item.name}". Refresh your cart and try again.`);
  }
  branchInventory.stockStatus = getStockStatus(branchInventory.stockQuantity, branchInventory.lowStockThreshold);
  await branchInventory.save();
}

async function restoreBranchInventoryItem(item) {
  const branchInventory = await BranchInventory.findByIdAndUpdate(
    item.branchInventory,
    { $inc: { stockQuantity: item.quantity } },
    { new: true }
  );
  if (!branchInventory) return;
  branchInventory.stockStatus = getStockStatus(branchInventory.stockQuantity, branchInventory.lowStockThreshold);
  await branchInventory.save();
}

function branchInventoryKey(productId, variantId) {
  return `${productId}:${variantId || ""}`;
}

async function resolveCheckoutBranch(preferredBranch) {
  if (preferredBranch) {
    const activeBranch = await Branch.findOne({ _id: preferredBranch, status: "Active" }).select("_id");
    if (!activeBranch) throw new ApiError(400, "Selected branch is not available");
    return activeBranch._id;
  }
  const defaultBranch = await Branch.findOne({ status: "Active" }).sort("-isDefault createdAt").select("_id");
  return defaultBranch?._id;
}

export const validateCoupon = asyncHandler(async (req, res) => {
  const code = String(req.params.code || "").trim().slice(0, 80);
  const subtotal = req.query.subtotal === undefined ? 0 : nonNegativeNumber(req.query.subtotal, "Subtotal");

  if (!code) throw new ApiError(400, "Coupon code is required");

  const coupon = await Coupon.findOne({ code: code.toUpperCase(), active: true });
  if (!coupon) throw new ApiError(404, "Invalid coupon code");

  validateCouponRules(coupon, subtotal);

  const discount = coupon.discountType === "percentage"
    ? Math.min(subtotal * (coupon.discountValue / 100), subtotal)
    : Math.min(coupon.discountValue, subtotal);

  res.json({
    success: true,
    data: {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minimumOrderAmount: coupon.minimumOrderAmount,
      discount
    }
  });
});

function safeEqual(actual, expected) {
  if (!actual) return false;
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}
