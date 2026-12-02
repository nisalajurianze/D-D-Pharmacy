import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";
import { Supplier } from "../models/Supplier.js";
import { Coupon } from "../models/Coupon.js";
import { AuditLog } from "../models/AuditLog.js";
import { PrescriptionRequest } from "../models/PrescriptionRequest.js";
import { ChatConversation } from "../models/ChatConversation.js";
import { Task } from "../models/Task.js";
import { StockMovement } from "../models/StockMovement.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

const exportModels = {
  orders: {
    model: Order,
    select: "orderNumber status payment.status fulfillmentMethod total createdAt",
    headers: ["orderNumber", "status", "paymentStatus", "fulfillmentMethod", "total", "createdAt"],
    map: (order) => ({
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.payment?.status,
      fulfillmentMethod: order.fulfillmentMethod,
      total: order.total,
      createdAt: order.createdAt
    })
  },
  revenue: {
    model: Order,
    filter: { status: { $ne: "Cancelled" } },
    select: "orderNumber status payment.method payment.status subtotal discountTotal deliveryFee total createdAt",
    headers: ["orderNumber", "status", "paymentMethod", "paymentStatus", "subtotal", "discountTotal", "deliveryFee", "total", "createdAt"],
    map: (order) => ({
      orderNumber: order.orderNumber,
      status: order.status,
      paymentMethod: order.payment?.method,
      paymentStatus: order.payment?.status,
      subtotal: order.subtotal,
      discountTotal: order.discountTotal,
      deliveryFee: order.deliveryFee,
      total: order.total,
      createdAt: order.createdAt
    })
  },
  analytics: {
    model: Order,
    select: "orderNumber status payment.status fulfillmentMethod subtotal discountTotal deliveryFee total createdAt",
    headers: ["orderNumber", "status", "paymentStatus", "fulfillmentMethod", "subtotal", "discountTotal", "deliveryFee", "total", "createdAt"],
    map: (order) => ({
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.payment?.status,
      fulfillmentMethod: order.fulfillmentMethod,
      subtotal: order.subtotal,
      discountTotal: order.discountTotal,
      deliveryFee: order.deliveryFee,
      total: order.total,
      createdAt: order.createdAt
    })
  },
  products: {
    model: Product,
    select: "name sku price stockQuantity stockStatus expiryDate",
    headers: ["name", "sku", "price", "stockQuantity", "stockStatus", "expiryDate"],
    map: (product) => ({
      name: product.name,
      sku: product.sku,
      price: product.price,
      stockQuantity: product.stockQuantity,
      stockStatus: product.stockStatus,
      expiryDate: product.expiryDate
    })
  },
  inventory: {
    model: StockMovement,
    select: "product variantId previousStock newStock changeAmount reason createdAt",
    headers: ["product", "variantId", "previousStock", "newStock", "changeAmount", "reason", "createdAt"],
    map: (m) => ({
      product: m.product,
      variantId: m.variantId,
      previousStock: m.previousStock,
      newStock: m.newStock,
      changeAmount: m.changeAmount,
      reason: m.reason,
      createdAt: m.createdAt
    })
  },
  customers: {
    model: User,
    select: "name email phone status loyaltyPoints createdAt updatedAt",
    filter: { role: "Customer" },
    headers: ["name", "email", "phone", "status", "loyaltyPoints", "createdAt", "updatedAt"],
    map: (user) => ({
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      loyaltyPoints: user.loyaltyPoints,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt
    })
  },
  suppliers: {
    model: Supplier,
    select: "name contactPerson phone email status",
    headers: ["name", "contactPerson", "phone", "email", "status"],
    map: (supplier) => ({
      name: supplier.name,
      contactPerson: supplier.contactPerson,
      phone: supplier.phone,
      email: supplier.email,
      status: supplier.status
    })
  },
  coupons: {
    model: Coupon,
    select: "code discountType discountValue minimumOrderAmount expiresAt active usedCount",
    headers: ["code", "discountType", "discountValue", "minimumOrderAmount", "expiresAt", "active", "usedCount"],
    map: (coupon) => ({
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minimumOrderAmount: coupon.minimumOrderAmount,
      expiresAt: coupon.expiresAt,
      active: coupon.active,
      usedCount: coupon.usedCount
    })
  },
  prescriptions: {
    model: PrescriptionRequest,
    select: "requestNumber guestName guestEmail guestPhone status ocrAssist.status createdAt",
    headers: ["requestNumber", "guestName", "guestEmail", "guestPhone", "status", "ocrStatus", "createdAt"],
    map: (rx) => ({
      requestNumber: rx.requestNumber,
      guestName: rx.guestName,
      guestEmail: rx.guestEmail,
      guestPhone: rx.guestPhone,
      status: rx.status,
      ocrStatus: rx.ocrAssist?.status,
      createdAt: rx.createdAt
    })
  },
  chat: {
    model: ChatConversation,
    select: "subject status source lastMessageAt createdAt",
    headers: ["subject", "status", "source", "lastMessageAt", "createdAt"],
    map: (chat) => ({
      subject: chat.subject,
      status: chat.status,
      source: chat.source,
      lastMessageAt: chat.lastMessageAt,
      createdAt: chat.createdAt
    })
  },
  tasks: {
    model: Task,
    select: "title priority status dueAt recurrence createdAt",
    headers: ["title", "priority", "status", "dueAt", "recurrence", "createdAt"],
    map: (task) => ({
      title: task.title,
      priority: task.priority,
      status: task.status,
      dueAt: task.dueAt,
      recurrence: task.recurrence,
      createdAt: task.createdAt
    })
  },
  "audit-logs": {
    model: AuditLog,
    select: "actor actionType targetType targetRecord ip userAgent createdAt",
    headers: ["actor", "actionType", "targetType", "targetRecord", "ip", "userAgent", "createdAt"],
    map: (log) => ({
      actor: log.actor,
      actionType: log.actionType,
      targetType: log.targetType,
      targetRecord: log.targetRecord,
      ip: log.ip,
      userAgent: log.userAgent,
      createdAt: log.createdAt
    })
  }
};

export const exportCsv = asyncHandler(async (req, res) => {
  const config = exportModels[req.params.type];
  if (!config) throw new ApiError(404, "Export type not supported");

  const queryFilter = { ...(config.filter || {}) };
  if (req.query.from || req.query.to) {
    queryFilter.createdAt = {};
    if (req.query.from) {
      const fromDate = new Date(String(req.query.from));
      if (!Number.isNaN(fromDate.getTime())) queryFilter.createdAt.$gte = fromDate;
    }
    if (req.query.to) {
      const toRaw = String(req.query.to).trim();
      const toDate = /^\d{4}-\d{2}-\d{2}$/.test(toRaw)
        ? new Date(`${toRaw}T23:59:59.999Z`)
        : new Date(toRaw);
      if (!Number.isNaN(toDate.getTime())) queryFilter.createdAt.$lte = toDate;
    }
    if (!Object.keys(queryFilter.createdAt).length) delete queryFilter.createdAt;
  }

  res.header("Content-Type", "text/csv");
  res.attachment(`${req.params.type}-${Date.now()}.csv`);

  const cursor = config.model.find(queryFilter).sort("-createdAt").limit(5000).select(config.select).cursor();

  const escape = (value) => {
    if (value === null || value === undefined) return "";
    const stringValue = String(value);
    const formulaSafeValue = /^[\s]*[=+\-@\t\r]/.test(stringValue) ? `'${stringValue}` : stringValue;
    const output = formulaSafeValue.replace(/"/g, '""');
    return /[",\n]/.test(output) ? `"${output}"` : output;
  };

  let headers = config.headers || [];
  let wroteHeader = false;
  if (headers.length) {
    res.write(headers.join(",") + "\n");
    wroteHeader = true;
  }

  for (let doc = await cursor.next(); doc != null; doc = await cursor.next()) {
    const row = config.map(doc);
    if (!wroteHeader) {
      headers = Object.keys(row);
      res.write(headers.join(",") + "\n");
      wroteHeader = true;
    }
    const line = headers.map((key) => escape(row[key])).join(",");
    res.write(line + "\n");
  }

  res.end();
});
