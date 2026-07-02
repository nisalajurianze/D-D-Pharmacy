import mongoose from "mongoose";

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 80 },
    discountType: { type: String, enum: ["percentage", "fixed"], required: true },
    discountValue: { type: Number, required: true, min: 0 },
    minimumOrderAmount: { type: Number, default: 0, min: 0 },
    expiresAt: Date,
    usageLimit: { type: Number, min: 0, max: 10_000_000 },
    usedCount: { type: Number, default: 0, min: 0, max: 10_000_000 },
    active: { type: Boolean, default: true },
    applicableProducts: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
      validate: { validator: maxItems(5000), message: "Coupon cannot target more than 5000 products" }
    },
    applicableCategories: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
      validate: { validator: maxItems(500), message: "Coupon cannot target more than 500 categories" }
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

couponSchema.index({ code: 1, active: 1, expiresAt: 1 });
couponSchema.pre("validate", function validateCouponLimits(next) {
  if (this.discountType === "percentage" && this.discountValue > 100) {
    this.invalidate("discountValue", "Percentage coupon discount cannot exceed 100");
  }
  if (this.usageLimit !== undefined && this.usedCount > this.usageLimit) {
    this.invalidate("usedCount", "Used count cannot exceed the coupon usage limit");
  }
  next();
});

export const Coupon = mongoose.model("Coupon", couponSchema);

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
