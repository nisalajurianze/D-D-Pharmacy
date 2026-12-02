import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
]);

const allowedExtensions = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "application/pdf": [".pdf"]
};

function validateFileExtension(file) {
  const dotIdx = file.originalname.lastIndexOf(".");
  if (dotIdx <= 0) return false;
  const ext = file.originalname.slice(dotIdx).toLowerCase();
  const expected = allowedExtensions[file.mimetype];
  if (expected && !expected.includes(ext)) {
    return false;
  }
  return true;
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    // The database policy applies the configurable limit after multipart parsing.
    // Keep an absolute memory ceiling here so an invalid request cannot exceed it.
    fileSize: 20 * 1024 * 1024,
    files: 6
  },
  fileFilter(req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new ApiError(400, "Only JPG, PNG, WebP, and PDF uploads are allowed"));
      return;
    }
    if (!validateFileExtension(file)) {
      callback(new ApiError(400, "File extension does not match the file type"));
      return;
    }
    const suspiciousPatterns = [/\.\./, /<script/i, /%00/, /\0/, /[\\/]/, /exec\(/i];
    if (suspiciousPatterns.some((p) => p.test(file.originalname))) {
      callback(new ApiError(400, "Invalid filename detected"));
      return;
    }
    callback(null, true);
  }
});
