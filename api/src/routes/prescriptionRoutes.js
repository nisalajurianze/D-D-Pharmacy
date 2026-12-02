import { Router } from "express";
import { z } from "zod";
import { createPrescription, getPrescription, listPrescriptions, prescriptionSchema, queueOcrAssist, updateOcrAssist, updateOcrAssistSchema, updatePrescription, updatePrescriptionSchema } from "../controllers/prescriptionController.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { authenticate, optionalAuthenticate } from "../middleware/auth.js";
import { requireAdmin, requirePermission } from "../middleware/authorize.js";
import { auditAction } from "../middleware/audit.js";
import { validate } from "../middleware/validate.js";
import { prescriptionRateLimiter } from "../middleware/security.js";
import { verifyTurnstile } from "../middleware/turnstile.js";

const idParamSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(/^[a-f0-9]{24}$/i, "Invalid prescription identifier")
  })
});

export const prescriptionRoutes = Router();

prescriptionRoutes.get("/", authenticate, listPrescriptions);
prescriptionRoutes.get("/:id", authenticate, validate(idParamSchema), getPrescription);
prescriptionRoutes.post("/", verifyTurnstile, optionalAuthenticate, validate(prescriptionSchema), prescriptionRateLimiter, createPrescription);
prescriptionRoutes.patch(
  "/:id",
  authenticate,
  requireAdmin,
  requirePermission(PERMISSIONS.REVIEW_PRESCRIPTIONS),
  validate(idParamSchema),
  validate(updatePrescriptionSchema),
  auditAction("review_prescription", "PrescriptionRequest"),
  updatePrescription
);
prescriptionRoutes.post(
  "/:id/ocr-assist/queue",
  authenticate,
  requireAdmin,
  requirePermission(PERMISSIONS.REVIEW_PRESCRIPTIONS),
  validate(idParamSchema),
  auditAction("queue_prescription_ocr_assist", "PrescriptionRequest"),
  queueOcrAssist
);
prescriptionRoutes.patch(
  "/:id/ocr-assist",
  authenticate,
  requireAdmin,
  requirePermission(PERMISSIONS.REVIEW_PRESCRIPTIONS),
  validate(idParamSchema),
  validate(updateOcrAssistSchema),
  auditAction("review_prescription_ocr_assist", "PrescriptionRequest"),
  updateOcrAssist
);
