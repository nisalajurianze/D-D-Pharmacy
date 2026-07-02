import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    text: { type: String, trim: true, maxlength: 2000 },
    photos: {
      type: [
      {
        url: { type: String, required: true, trim: true, maxlength: 2000, validate: { validator: isSafeMediaLink, message: "Review photo URL must use an internal path or https://" } },
        publicId: { type: String, required: true, trim: true, maxlength: 300 },
        originalName: { type: String, trim: true, maxlength: 255 },
        status: { type: String, enum: ["Pending", "Approved", "Hidden"], default: "Pending" },
        moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        moderatedAt: Date
      }
      ],
      validate: { validator: maxItems(4), message: "A review cannot contain more than 4 photos" }
    },
    status: { type: String, enum: ["Pending", "Approved", "Hidden", "Deleted"], default: "Pending" }
  },
  { timestamps: true }
);

reviewSchema.index({ product: 1, status: 1, createdAt: -1 });
reviewSchema.index({ status: 1, createdAt: -1 });
reviewSchema.index({ customer: 1, product: 1 }, { unique: true });

export const Review = mongoose.model("Review", reviewSchema);

function isSafeMediaLink(value) {
  return !value || value.startsWith("/") || value.startsWith("https://");
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
