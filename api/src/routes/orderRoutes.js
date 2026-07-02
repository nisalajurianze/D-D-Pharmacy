import { Router } from "express";
import {
  checkoutSchema,
  cancelOrderSchema,
  manualOrderSchema,
  requestOrderEdit,
  requestOrderEditSchema,
  submitPaymentReceiptSchema,
  updateOrderStatusSchema,
  verifyPaymentSchema,
  cancelOrder,
  createCheckoutOrder,
  createOrderPaymentSession,
  createManualOrder,
  dispatchOrderToCourier,
  getInvoice,
  downloadInvoicePdf,
  getOrder,
  listOrders,
  submitPaymentReceipt,
  reorderItems,
  refreshOrderCourierTracking,
  updateOrderStatus,
  verifyPayment,
  validateCoupon
} from "../controllers/orderController.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { authenticate } from "../middleware/auth.js";
import { requireAdmin, requirePermission } from "../middleware/authorize.js";
import { auditAction } from "../middleware/audit.js";
import { validate } from "../middleware/validate.js";
import { orderRateLimiter } from "../middleware/security.js";

export const orderRoutes = Router();

orderRoutes.use(authenticate);
orderRoutes.get("/", listOrders);
orderRoutes.get("/coupons/validate/:code", validateCoupon);
orderRoutes.post("/checkout", orderRateLimiter, validate(checkoutSchema), createCheckoutOrder);
orderRoutes.post("/manual", orderRateLimiter, requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), validate(manualOrderSchema), auditAction("create_manual_order", "Order"), createManualOrder);
orderRoutes.get("/:id", getOrder);
orderRoutes.post("/:id/reorder", reorderItems);
orderRoutes.patch("/:id/edit-request", orderRateLimiter, validate(requestOrderEditSchema), requestOrderEdit);
orderRoutes.post("/:id/payment-session", orderRateLimiter, createOrderPaymentSession);
orderRoutes.patch("/:id/cancel", orderRateLimiter, validate(cancelOrderSchema), cancelOrder);
orderRoutes.patch("/:id/status", requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), validate(updateOrderStatusSchema), auditAction("update_order_status", "Order"), updateOrderStatus);
orderRoutes.post("/:id/courier/dispatch", requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), auditAction("dispatch_order_to_courier", "Order"), dispatchOrderToCourier);
orderRoutes.post("/:id/courier/refresh", requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), auditAction("refresh_order_courier_tracking", "Order"), refreshOrderCourierTracking);
orderRoutes.patch("/:id/payment-receipt", orderRateLimiter, validate(submitPaymentReceiptSchema), submitPaymentReceipt);
orderRoutes.patch("/:id/verify-payment", requireAdmin, requirePermission(PERMISSIONS.MANAGE_PAYMENTS), validate(verifyPaymentSchema), auditAction("verify_payment", "Order"), verifyPayment);
orderRoutes.get("/:id/invoice", getInvoice);
orderRoutes.get("/:id/invoice/download", downloadInvoicePdf);
