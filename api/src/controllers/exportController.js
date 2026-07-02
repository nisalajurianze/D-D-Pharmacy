import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";
import { Supplier } from "../models/Supplier.js";
import { Coupon } from "../models/Coupon.js";
import { AuditLog } from "../models/AuditLog.js";
import { toCsv } from "../utils/csv.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";

const exportModels = {
  orders: {
    model: Order,
    select: "orderNumber status payment.status fulfillmentMethod total createdAt",
    map: (order) => ({
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.payment?.status,
      fulfillmentMethod: order.fulfillmentMethod,
      total: order.total,
      createdAt: order.createdAt
    })
  },
  products: {
    model: Product,
    select: "name sku price stockQuantity stockStatus expiryDate",
    map: (product) => ({
      name: product.name,
      sku: product.sku,
      price: product.price,
      stockQuantity: product.stockQuantity,
      stockStatus: product.stockStatus,
      expiryDate: product.expiryDate
    })
  },
  customers: {
    model: User,
    select: "name email phone status loyaltyPoints createdAt updatedAt",
    filter: { role: "Customer" },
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
  "audit-logs": {
    model: AuditLog,
    select: "actor actionType targetType targetRecord ip userAgent createdAt",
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

  res.header("Content-Type", "text/csv");
  res.attachment(`${req.params.type}-${Date.now()}.csv`);

  const cursor = config.model.find(config.filter || {}).sort("-createdAt").limit(5000).select(config.select).cursor();

  const escape = (value) => {
    if (value === null || value === undefined) return "";
    const stringValue = String(value);
    const formulaSafeValue = /^[\s]*[=+\-@]/.test(stringValue) ? `'${stringValue}` : stringValue;
    const output = formulaSafeValue.replace(/"/g, '""');
    return /[",\n]/.test(output) ? `"${output}"` : output;
  };

  let hasHeaders = false;
  let headers = [];

  for (let doc = await cursor.next(); doc != null; doc = await cursor.next()) {
    const row = config.map(doc);
    if (!hasHeaders) {
      headers = Object.keys(row);
      res.write(headers.join(",") + "\n");
      hasHeaders = true;
    }
    const line = headers.map((key) => escape(row[key])).join(",");
    res.write(line + "\n");
  }

  res.end();
});
