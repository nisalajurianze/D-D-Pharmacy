import { PrescriptionRequest } from "../models/PrescriptionRequest.js";
import { ApiError } from "../utils/ApiError.js";
import Tesseract from "tesseract.js";

export async function queuePrescriptionOcrAssist(prescriptionId) {
  const prescription = await PrescriptionRequest.findById(prescriptionId);
  if (!prescription) throw new ApiError(404, "Prescription request not found");
  if (!prescription.uploads?.length) throw new ApiError(400, "Upload a prescription image before queueing OCR assistance");

  prescription.ocrAssist = {
    ...prescription.ocrAssist?.toObject?.(),
    status: "Processing",
    provider: "tesseract.js",
    queuedAt: new Date(),
    notes: "OCR is running in the background."
  };
  await prescription.save();

  // Run OCR in background
  runOcrBackground(prescriptionId, prescription.uploads[0].url).catch(err => {
    console.error("OCR Background Error:", err);
  });

  return prescription;
}

async function runOcrBackground(prescriptionId, imageUrl) {
  try {
    const { data: { text } } = await Tesseract.recognize(imageUrl, "eng", {
      logger: m => console.log(m)
    });
    
    await PrescriptionRequest.findByIdAndUpdate(prescriptionId, {
      "ocrAssist.status": "Completed",
      "ocrAssist.extractedText": text,
      "ocrAssist.notes": "OCR completed. Please review accuracy."
    });
  } catch (error) {
    await PrescriptionRequest.findByIdAndUpdate(prescriptionId, {
      "ocrAssist.status": "Failed",
      "ocrAssist.notes": "OCR failed: " + error.message
    });
  }
}
