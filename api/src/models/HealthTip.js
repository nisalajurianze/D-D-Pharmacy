import mongoose from "mongoose";

const healthTipSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 220 },
    excerpt: { type: String, trim: true, maxlength: 1000 },
    body: { type: String, trim: true, maxlength: 50_000 },
    image: {
      url: {
        type: String,
        trim: true,
        maxlength: 1000,
        validate: { validator: isSafeMediaLink, message: "Image URL must use an internal path or https://" }
      },
      publicId: { type: String, trim: true, maxlength: 300 },
      alt: { type: String, trim: true, maxlength: 300 }
    },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    status: { type: String, enum: ["Published", "Draft", "Hidden"], default: "Draft" },
    publishedAt: Date,
    tags: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 80 }],
      validate: { validator: (tags) => !tags || tags.length <= 30, message: "Health tips cannot contain more than 30 tags" }
    },
    safetyDisclaimer: {
      type: String,
      maxlength: 1000,
      default: "This article is for general information only and is not medical advice."
    }
  },
  { timestamps: true }
);

healthTipSchema.index({ title: "text", excerpt: "text", body: "text", tags: "text" });
healthTipSchema.index({ status: 1, publishedAt: -1 });
healthTipSchema.index({ status: 1, createdAt: -1 });
healthTipSchema.index({ author: 1, status: 1 });

export const HealthTip = mongoose.model("HealthTip", healthTipSchema);

function isSafeMediaLink(value) {
  return !value || value.startsWith("/") || value.startsWith("https://");
}
