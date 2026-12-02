import { Router } from "express";
import { recordConsent, requestDeletion, exportData, consentSchema, deletionRequestSchema } from "../controllers/privacyController.js";
import { validate } from "../middleware/validate.js";

export const customerPrivacyRoutes = Router();

customerPrivacyRoutes.post("/consent", validate(consentSchema), recordConsent);
customerPrivacyRoutes.post("/delete-request", validate(deletionRequestSchema), requestDeletion);
customerPrivacyRoutes.get("/data-export", exportData);
