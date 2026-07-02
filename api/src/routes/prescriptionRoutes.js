import { Router } from "express";
import { createPrescription, listPrescriptions, prescriptionSchema, queueOcrAssist, updateOcrAssist, updateOcrAssistSchema, updatePrescription, updatePrescriptionSchema } from "../controllers/prescriptionController.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { authenticate, optionalAuthenticate } from "../middleware/auth.js";
import { requireAdmin, requirePermission } from "../middleware/authorize.js";
import { auditAction } from "../middleware/audit.js";
import { validate } from "../middleware/validate.js";
import { prescriptionRateLimiter } from "../middleware/security.js";
import { verifyTurnstile } from "../middleware/turnstile.js";

export const prescriptionRoutes = Router();

prescriptionRoutes.get("/", authenticate, listPrescriptions);
prescriptionRoutes.post("/", prescriptionRateLimiter, verifyTurnstile, optionalAuthenticate, validate(prescriptionSchema), createPrescription);
prescriptionRoutes.patch(
  "/:id",
  authenticate,
  requireAdmin,
  requirePermission(PERMISSIONS.REVIEW_PRESCRIPTIONS),
  validate(updatePrescriptionSchema),
  auditAction("review_prescription", "PrescriptionRequest"),
  updatePrescription
);
prescriptionRoutes.post(
  "/:id/ocr-assist/queue",
  authenticate,
  requireAdmin,
  requirePermission(PERMISSIONS.REVIEW_PRESCRIPTIONS),
  auditAction("queue_prescription_ocr_assist", "PrescriptionRequest"),
  queueOcrAssist
);
prescriptionRoutes.patch(
  "/:id/ocr-assist",
  authenticate,
  requireAdmin,
  requirePermission(PERMISSIONS.REVIEW_PRESCRIPTIONS),
  validate(updateOcrAssistSchema),
  auditAction("review_prescription_ocr_assist", "PrescriptionRequest"),
  updateOcrAssist
);
