import crypto from "node:crypto";
import { Order } from "../../models/Order.js";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { buildVerifiedInvoice } from "../../services/invoiceService.js";
import { createPaymentGatewaySession } from "../../services/paymentGatewayService.js";
import { createNotification } from "../../services/notificationService.js";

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

  const { UploadAsset } = await import("../../models/UploadAsset.js");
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

  const resolvedType =
    fileType ||
    (asset.format === "pdf" || asset.resourceType === "raw"
      ? "application/pdf"
      : asset.format
        ? `image/${asset.format}`
        : "image/jpeg");

  order.payment.status = "Payment Submitted";
  order.payment.receipt = {
    url: asset.url,
    publicId,
    fileType: resolvedType,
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
  // Support 1: Native PayHere IPN format (md5sig present in payload)
  if (req.body?.md5sig) {
    const merchantSecret = env.PAYMENT_GATEWAY_SECRET_KEY || env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
    if (!merchantSecret) {
      throw new ApiError(503, "Payment gateway secret is not configured");
    }

    const { merchant_id, order_id, payhere_amount, payhere_currency, status_code, md5sig, payment_id, method } = req.body;
    const hashedSecret = crypto.createHash("md5").update(merchantSecret).digest("hex").toUpperCase();
    const formattedAmount = Number(payhere_amount || 0).toFixed(2);
    const hashString = `${merchant_id || ""}${order_id || ""}${formattedAmount}${payhere_currency || ""}${status_code || ""}${hashedSecret}`;
    const expectedSig = crypto.createHash("md5").update(hashString).digest("hex").toUpperCase();

    if (!safeEqual(String(md5sig).toUpperCase(), expectedSig)) {
      throw new ApiError(401, "Invalid PayHere payment signature");
    }

    const order = await Order.findOne({
      $or: [
        { orderNumber: order_id },
        { "payment.gatewaySessionId": order_id }
      ]
    });
    if (!order) throw new ApiError(404, "Order not found");
    if (order.payment?.method !== "Payment Gateway") {
      throw new ApiError(400, "Order is not configured for gateway payment");
    }
    if (env.PAYMENT_GATEWAY_PUBLIC_KEY && String(merchant_id || "") !== env.PAYMENT_GATEWAY_PUBLIC_KEY) {
      throw new ApiError(400, "PayHere merchant_id mismatch");
    }

    const statusCode = String(status_code || "");
    if (statusCode === "2") {
      if (String(payhere_currency || "").toUpperCase() !== "LKR") {
        throw new ApiError(400, "Unexpected payment currency");
      }
      if (Math.abs(Number(payhere_amount || 0) - Number(order.total || 0)) > 0.01) {
        throw new ApiError(400, "Payment amount mismatch");
      }
      if (order.payment.status !== "Paid") {
        order.payment.status = "Paid";
        order.payment.paidAt = new Date();
        order.payment.reference = payment_id || order.payment.reference;
        order.verifiedInvoice.available = true;
        order.verifiedInvoice.verifiedAt = new Date();
        order.statusTimeline.push({
          status: order.status,
          note: order.status === "Cancelled"
            ? "PayHere confirmed payment for cancelled order. Manual refund review required."
            : `PayHere confirmed payment (Payment ID: ${payment_id || "N/A"}, Method: ${method || "Card/Gateway"})`
        });
      }
    } else if (statusCode === "-1") {
      if (order.payment.status !== "Paid") {
        order.payment.status = "Cancelled";
        order.statusTimeline.push({ status: order.status, note: "PayHere reported payment cancelled by user" });
      }
    } else if (["-2", "-3"].includes(statusCode)) {
      if (order.payment.status !== "Paid") {
        order.payment.status = "Failed";
        order.statusTimeline.push({ status: order.status, note: `PayHere reported payment failure (status code ${statusCode})` });
      }
    }
    await order.save();
    if (statusCode === "2" && order.customer) {
      await createNotification({
        recipient: order.customer,
        type: "payment_approved",
        title: "Payment received",
        message: `Online payment for order ${order.orderNumber} was confirmed.`,
        relatedModel: "Order",
        relatedId: order._id
      }).catch(() => {});
    }
    return res.json({ success: true, data: { orderNumber: order.orderNumber, paymentStatus: order.payment.status } });
  }

  // Support 2: Generic webhook signature flow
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

  const order = await Order.findOne({
    $or: [
      { "payment.gatewaySessionId": sessionId },
      { orderNumber: sessionId }
    ]
  });
  if (!order) throw new ApiError(404, "Payment session not found");
  if (order.payment?.method !== "Payment Gateway") {
    throw new ApiError(400, "Order is not configured for gateway payment");
  }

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
  if (!approved && order.status === "Completed" && order.payment.status === "Paid") {
    throw new ApiError(400, "Paid completed orders cannot be rejected back to unpaid.");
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
  order.statusTimeline.push({
    status: order.status,
    note: `Bank transfer receipt ${approved ? "approved" : "rejected"}${req.validated.body.notes ? `: ${req.validated.body.notes}` : ""}`,
    changedBy: req.user._id
  });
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

  const { generateInvoicePdf } = await import("../../services/invoicePdfService.js");
  await generateInvoicePdf(order, res);
});

export const verifyInvoicePublic = asyncHandler(async (req, res) => {
  const orderNumber = String(req.params.orderNumber || "").trim().slice(0, 80);
  if (!orderNumber) throw new ApiError(400, "Order number is required");
  const order = await Order.findOne({ orderNumber }).select("orderNumber status payment.status total createdAt");
  if (!order || order.payment.status !== "Paid") throw new ApiError(404, "Verified invoice not found");
  res.json({ success: true, data: order });
});

function safeEqual(actual, expected) {
  if (!actual) return false;
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}
