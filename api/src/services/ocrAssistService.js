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

  // Run OCR in background for all uploaded document pages
  const imageUrls = prescription.uploads
    .filter((u) => u?.url && u.resourceType !== "raw" && u.format !== "pdf" && !/\.pdf($|\?)/i.test(u.url))
    .map((u) => u.url);
  if (!imageUrls.length) {
    await PrescriptionRequest.findByIdAndUpdate(prescriptionId, {
      "ocrAssist.status": "Ready for Pharmacist Review",
      "ocrAssist.processedAt": new Date(),
      "ocrAssist.notes": "Uploaded document is a PDF/non-image file. Manual pharmacist inspection required."
    });
    return PrescriptionRequest.findById(prescriptionId);
  }
  runOcrBackground(prescriptionId, imageUrls).catch((err) => {
    console.error("OCR Background Error:", err);
  });

  return prescription;
}

async function runOcrBackground(prescriptionId, imageUrls) {
  try {
    const urls = Array.isArray(imageUrls) ? imageUrls : [imageUrls];
    const results = [];

    for (let i = 0; i < urls.length; i++) {
      const { data: { text } } = await Tesseract.recognize(urls[i], "eng", {
        logger: () => {}
      });
      if (text?.trim()) {
        results.push(urls.length > 1 ? `--- Page ${i + 1} ---\n${text.trim()}` : text.trim());
      }
    }

    const combinedText = results.join("\n\n");
    await PrescriptionRequest.findByIdAndUpdate(prescriptionId, {
      "ocrAssist.status": "Ready for Pharmacist Review",
      "ocrAssist.processedAt": new Date(),
      "ocrAssist.extractedText": combinedText,
      "ocrAssist.notes": `OCR completed for ${urls.length} document page(s). Review clinical accuracy.`
    });
  } catch (error) {
    await PrescriptionRequest.findByIdAndUpdate(prescriptionId, {
      "ocrAssist.status": "Failed",
      "ocrAssist.notes": "OCR failed: " + error.message
    });
  }
}
