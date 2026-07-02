export const DEFAULT_UPLOAD_POLICY = {
  maxUploadMb: 8,
  allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"]
};

export function getUploadPolicy(settings) {
  const maxUploadMb = Number(settings?.uploadPolicy?.maxUploadMb);
  const allowedMimeTypes = settings?.uploadPolicy?.allowedMimeTypes;
  return {
    maxUploadMb: Number.isFinite(maxUploadMb) && maxUploadMb > 0
      ? maxUploadMb
      : DEFAULT_UPLOAD_POLICY.maxUploadMb,
    allowedMimeTypes: Array.isArray(allowedMimeTypes) && allowedMimeTypes.length
      ? allowedMimeTypes
      : DEFAULT_UPLOAD_POLICY.allowedMimeTypes
  };
}

export function uploadValidationError(file, policy, label = "file") {
  if (!policy.allowedMimeTypes.includes(file.type)) {
    return `Invalid ${label} format. Use a file type allowed by the current upload policy.`;
  }
  if (file.size > policy.maxUploadMb * 1024 * 1024) {
    return `The ${label} is too large. Max size allowed is ${policy.maxUploadMb}MB.`;
  }
  return "";
}
