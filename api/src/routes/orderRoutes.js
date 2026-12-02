import { Router } from "express";
import { z } from "zod";
import {
  checkoutSchema,
  cancelOrderSchema,
  manualOrderSchema,
  pharmacistOverrideSchema,
  requestOrderEdit,
  requestOrderEditSchema,
  resolveOrderEditRequest,
  resolveOrderEditRequestSchema,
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
import { recordPharmacistOverride } from "../controllers/order/orderOverride.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { authenticate } from "../middleware/auth.js";
import { requireAdmin, requirePermission } from "../middleware/authorize.js";
import { auditAction } from "../middleware/audit.js";
import { validate } from "../middleware/validate.js";
import { orderRateLimiter } from "../middleware/security.js";

const idParamSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(/^[a-f0-9]{24}$/i, "Invalid order identifier")
  })
});

export const orderRoutes = Router();

orderRoutes.use(authenticate);
orderRoutes.get("/", listOrders);
orderRoutes.get("/coupons/validate/:code", validateCoupon);
orderRoutes.post("/checkout", orderRateLimiter, validate(checkoutSchema), createCheckoutOrder);
orderRoutes.post("/manual", requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), validate(manualOrderSchema), auditAction("create_manual_order", "Order"), createManualOrder);
orderRoutes.get("/:id", validate(idParamSchema), getOrder);
orderRoutes.post("/:id/reorder", validate(idParamSchema), reorderItems);
orderRoutes.patch("/:id/edit-request", validate(idParamSchema), validate(requestOrderEditSchema), requestOrderEdit);
orderRoutes.patch("/:id/edit-requests/:requestId", validate(idParamSchema), requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), validate(resolveOrderEditRequestSchema), auditAction("resolve_order_edit_request", "Order"), resolveOrderEditRequest);
orderRoutes.post("/:id/payment-session", validate(idParamSchema), createOrderPaymentSession);
orderRoutes.patch("/:id/cancel", validate(idParamSchema), validate(cancelOrderSchema), cancelOrder);
orderRoutes.patch("/:id/status", validate(idParamSchema), requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), validate(updateOrderStatusSchema), auditAction("update_order_status", "Order"), updateOrderStatus);
orderRoutes.post("/:id/courier/dispatch", validate(idParamSchema), requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), auditAction("dispatch_order_to_courier", "Order"), dispatchOrderToCourier);
orderRoutes.post("/:id/courier/refresh", validate(idParamSchema), requireAdmin, requirePermission(PERMISSIONS.MANAGE_ORDERS), auditAction("refresh_order_courier_tracking", "Order"), refreshOrderCourierTracking);
orderRoutes.patch("/:id/payment-receipt", validate(idParamSchema), validate(submitPaymentReceiptSchema), submitPaymentReceipt);
orderRoutes.patch("/:id/verify-payment", validate(idParamSchema), requireAdmin, requirePermission(PERMISSIONS.MANAGE_PAYMENTS), validate(verifyPaymentSchema), auditAction("verify_payment", "Order"), verifyPayment);
orderRoutes.post("/:id/override", validate(idParamSchema), requireAdmin, requirePermission(PERMISSIONS.REVIEW_PRESCRIPTIONS), validate(pharmacistOverrideSchema), auditAction("pharmacist_override", "Order"), recordPharmacistOverride);
orderRoutes.get("/:id/invoice", validate(idParamSchema), getInvoice);
orderRoutes.get("/:id/invoice/download", validate(idParamSchema), downloadInvoicePdf);
