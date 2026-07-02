import QRCode from "qrcode";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { BranchSetting } from "../models/Settings.js";

export async function buildVerifiedInvoice(order) {
  if (!order) throw new ApiError(404, "Order not found");
  const paid = order.payment?.status === "Paid";
  if (!paid || order.status === "Cancelled") {
    throw new ApiError(403, "Verified bill is available only after payment/order verification");
  }

  const branch = await BranchSetting.findOne({ key: "default" }).lean();
  const verifyUrl = `${env.INVOICE_VERIFY_BASE_URL || ""}/${encodeURIComponent(order.orderNumber)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl);

  return {
    orderNumber: order.orderNumber,
    orderDate: order.createdAt,
    customer: order.customerSnapshot,
    fulfillmentMethod: order.fulfillmentMethod,
    delivery: order.delivery,
    pickup: order.pickup,
    payment: order.payment,
    items: order.items,
    subtotal: order.subtotal,
    discountTotal: order.discountTotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    orderStatus: order.status,
    verifiedLabel: "Paid / Verified",
    pharmacy: {
      storeName: branch?.storeName || "Premium Pharmacy",
      branchName: branch?.branchName || "Main Branch",
      address: branch?.address || "",
      phone: branch?.phone || "",
      email: branch?.email || ""
    },
    verifyUrl,
    qrDataUrl
  };
}
