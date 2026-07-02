const restrictedSignals = [
  "adult",
  "allergy",
  "antacid",
  "antihistamine",
  "cold",
  "controlled",
  "cough",
  "decongestant",
  "laxative",
  "medicine",
  "medication",
  "nicotine",
  "otc",
  "pain",
  "pharmacy-only",
  "restricted",
  "sleep"
];

export const SAFETY_ACKNOWLEDGEMENT_TEXT =
  "I confirm I am purchasing for appropriate personal use, will follow the product label or pharmacist instructions, and understand prescription or medical questions require pharmacist/admin review.";

export function requiresSafetyAcknowledgement(product) {
  if (!product) return false;
  if (product.isPrescriptionRequired) return true;

  const category = product.category || {};
  const text = [
    product.name,
    product.brand,
    product.description,
    ...(product.tags || []),
    ...(product.keywords || []),
    category.name,
    category.section
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return restrictedSignals.some((signal) => text.includes(signal));
}
