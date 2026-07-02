import { PrescriptionRequest } from "../models/PrescriptionRequest.js";
import { ApiError } from "../utils/ApiError.js";

export async function queuePrescriptionOcrAssist(prescriptionId) {
  const prescription = await PrescriptionRequest.findById(prescriptionId);
  if (!prescription) throw new ApiError(404, "Prescription request not found");
  if (!prescription.uploads?.length) throw new ApiError(400, "Upload a prescription image before queueing OCR assistance");

  prescription.ocrAssist = {
    ...prescription.ocrAssist?.toObject?.(),
    status: "Queued",
    provider: process.env.OCR_PROVIDER || "manual-review-adapter",
    queuedAt: new Date(),
    notes: "OCR output is assistive only. A pharmacist must review and confirm any extracted text or product match."
  };
  await prescription.save();
  return prescription;
}
