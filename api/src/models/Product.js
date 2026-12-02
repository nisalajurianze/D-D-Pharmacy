import mongoose from "mongoose";
import { stockStatuses } from "../constants/enums.js";

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
      validate: { validator: isSafeMediaLink, message: "Image URL must use an internal path or https://" }
    },
    publicId: { type: String, trim: true, maxlength: 300 },
    alt: { type: String, trim: true, maxlength: 300 },
    width: Number,
    height: Number,
    displayOrder: { type: Number, default: 0 }
  },
  { _id: true }
);

const productVariantSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    sku: { type: String, required: true, trim: true, maxlength: 120 },
    barcode: { type: String, trim: true, maxlength: 120 },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    stockQuantity: { type: Number, default: 0, min: 0 },
    stockStatus: { type: String, enum: stockStatuses, default: "Available" }
  },
  { _id: true }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 220 },
    brand: { type: String, trim: true, maxlength: 160 },
    sku: { type: String, unique: true, sparse: true, trim: true, maxlength: 120 },
    barcode: { type: String, unique: true, sparse: true, trim: true, maxlength: 120 },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier" },
    tags: { type: [{ type: String, lowercase: true, trim: true, maxlength: 80 }], validate: { validator: maxItems(50), message: "A product cannot have more than 50 tags" } },
    keywords: { type: [{ type: String, lowercase: true, trim: true, maxlength: 80 }], validate: { validator: maxItems(100), message: "A product cannot have more than 100 keywords" } },
    description: { type: String, trim: true, maxlength: 10_000 },
    safeNotes: {
      type: String,
      maxlength: 2000,
      default:
        "For medicine-related questions, please contact the pharmacist/admin. This product page does not provide diagnosis or dosage advice."
    },
    images: { type: [imageSchema], validate: { validator: maxItems(12), message: "A product cannot have more than 12 images" } },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    discountBadge: { type: String, trim: true, maxlength: 120 },
    stockQuantity: { type: Number, default: 0, min: 0 },
    stockStatus: { type: String, enum: stockStatuses, default: "Available" },
    branchAllocationVersion: { type: Number, default: 0, min: 0, select: false },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    expiryDate: Date,
    batchNumber: { type: String, trim: true, maxlength: 120 },
    isPrescriptionRequired: { type: Boolean, default: false },
    medicineClassification: {
      type: String,
      enum: ["OTC", "Pharmacy-Only", "Prescription", "Controlled"],
      default: "OTC"
    },
    maxFulfillmentQuantity: {
      type: Number,
      default: 99,
      min: 1
    },
    isVisible: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
    isBestSelling: { type: Boolean, default: false },
    isSpecialOffer: { type: Boolean, default: false },
    soldCount: { type: Number, default: 0, min: 0 },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    frequentlyBoughtTogether: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
      validate: { validator: maxItems(8), message: "A product cannot link more than 8 frequently bought together items" }
    },
    internalNotes: {
      type: [
      {
        note: { type: String, trim: true, maxlength: 2000 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        createdAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "A product cannot have more than 200 internal notes" }
    },
    variants: { type: [productVariantSchema], validate: { validator: maxItems(100), message: "A product cannot have more than 100 variants" } }
  },
  { timestamps: true }
);

productSchema.index({
  name: "text",
  brand: "text",
  description: "text",
  tags: "text",
  keywords: "text"
});
productSchema.index({ category: 1, isVisible: 1, stockStatus: 1 });
productSchema.index({ price: 1, createdAt: -1 });
productSchema.index({ isFeatured: 1, isBestSelling: 1, isSpecialOffer: 1 });
productSchema.index({ stockQuantity: 1, lowStockThreshold: 1 });
productSchema.index({ expiryDate: 1 });
productSchema.index({ supplier: 1 });
productSchema.index({ "variants.sku": 1 });
productSchema.index({ "variants.barcode": 1 });

productSchema.pre("validate", function syncVariantStock(next) {
  const linkedProductIds = (this.frequentlyBoughtTogether || []).map(String);
  if (new Set(linkedProductIds).size !== linkedProductIds.length) {
    this.invalidate("frequentlyBoughtTogether", "Frequently bought together links cannot contain duplicates");
  }
  if (this._id && linkedProductIds.includes(String(this._id))) {
    this.invalidate("frequentlyBoughtTogether", "A product cannot link itself as a frequently bought together item");
  }
  if (this.variants?.length) {
    for (const variant of this.variants) {
      variant.stockStatus = stockStatusFor(variant.stockQuantity, this.lowStockThreshold);
    }
    this.stockQuantity = this.variants.reduce((sum, variant) => sum + variant.stockQuantity, 0);
    this.stockStatus = stockStatusFor(this.stockQuantity, this.lowStockThreshold);
  }
  next();
});

productSchema.virtual("daysUntilExpiry").get(function () {
  if (!this.expiryDate) return null;
  const diff = this.expiryDate.getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

productSchema.set("toJSON", { virtuals: true });
productSchema.set("toObject", { virtuals: true });

export const Product = mongoose.model("Product", productSchema);

function stockStatusFor(quantity, threshold = 5) {
  if (quantity <= 0) return "Out of Stock";
  if (quantity <= threshold) return "Low Stock";
  return "Available";
}

function isSafeMediaLink(value) {
  return !value || value.startsWith("/") || value.startsWith("https://");
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
