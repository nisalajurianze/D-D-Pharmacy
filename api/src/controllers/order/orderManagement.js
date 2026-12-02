import { Order } from "../../models/Order.js";
import { User } from "../../models/User.js";
import { Coupon } from "../../models/Coupon.js";
import { LoyaltySetting } from "../../models/Settings.js";
import { orderStatuses } from "../../constants/enums.js";
import { ApiError } from "../../utils/ApiError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { getPagination, paginatedResponse } from "../../utils/pagination.js";
import { buildTextSearch } from "../../utils/search.js";
import { withProductionTransaction } from "../../utils/mongoTransaction.js";
import { createNotification } from "../../services/notificationService.js";
import { dispatchCourierOrder, refreshCourierOrder } from "../../services/courierService.js";
import { restockReservedOrderItems } from "./orderInventory.js";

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

export const resolveOrderEditRequest = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id).populate("customer", "email name phone");
  if (!order) throw new ApiError(404, "Order not found");
  const editReq = order.customerEditRequests?.id(req.params.requestId);
  if (!editReq) throw new ApiError(404, "Order edit request not found");

  const { status, adminNote } = req.validated.body;
  editReq.status = status;
  editReq.reviewedBy = req.user._id;
  editReq.reviewedAt = new Date();
  if (adminNote !== undefined) editReq.adminNote = adminNote;
  order.statusTimeline.push({
    status: order.status,
    note: `Edit request ${status.toLowerCase()}${adminNote ? `: ${adminNote}` : ""}`,
    changedBy: req.user._id
  });
  await order.save();

  if (order.customer) {
    await createNotification({
      recipient: order.customer._id,
      type: "order_edit_request_resolved",
      title: `Order edit request ${status.toLowerCase()}`,
      message: `Your edit request for order ${order.orderNumber} was ${status.toLowerCase()}.${adminNote ? ` Note: ${adminNote}` : ""}`,
      relatedModel: "Order",
      relatedId: order._id,
      email: order.customer.email
    });
  }

  res.json({ success: true, data: order });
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

const orderStatusTransitions = {
  Pending: ["Under Review", "Confirmed", "Cancelled"],
  "Under Review": ["Confirmed", "Cancelled"],
  Confirmed: ["Ready for Pickup", "Out for Delivery", "Completed", "Cancelled"],
  "Ready for Pickup": ["Completed", "Cancelled"],
  "Out for Delivery": ["Completed"],
  Completed: [],
  Cancelled: []
};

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

  // Handle cancellation, coupons, and loyalty points on state transition
  if (oldStatus !== newStatus) {
    if (newStatus === "Cancelled") {
      if (order.payment?.status === "Paid") {
        order.statusTimeline.push({
          status: "Cancelled",
          note: "Paid order requires manual refund review.",
          changedBy: req.user._id
        });
      }
      if (order.customer && order.loyaltyPointsRedeemed > 0) {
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
    } else if (
      newStatus === "Completed" &&
      oldStatus !== "Completed" &&
      order.customer &&
      order.payment?.status === "Paid" &&
      order.loyaltyPointsEarned <= 0
    ) {
      const loyaltySetting = await LoyaltySetting.findOne({ key: "default" });
      if (loyaltySetting && loyaltySetting.enabled) {
        const rate = loyaltySetting.earnPointsPerCurrency ?? 0.05;
        const pointsEarned = Math.floor(order.total * rate);
        if (pointsEarned > 0) {
          order.loyaltyPointsEarned = pointsEarned;
          await User.findByIdAndUpdate(order.customer._id, {
            $inc: { loyaltyPoints: pointsEarned }
          });
        }
        const claimedReferral = await User.findOneAndUpdate(
          {
            _id: order.customer._id,
            referredBy: { $exists: true, $ne: null },
            referralRewardedAt: { $exists: false }
          },
          { $set: { referralRewardedAt: new Date() } },
          { new: false }
        ).select("referredBy");
        if (claimedReferral?.referredBy) {
          await User.findByIdAndUpdate(claimedReferral.referredBy, { $inc: { loyaltyPoints: 100 } });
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
