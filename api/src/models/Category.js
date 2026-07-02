import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 180 },
    description: { type: String, trim: true, maxlength: 2000 },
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
    parent: { type: mongoose.Schema.Types.ObjectId, ref: "Category" },
    section: { type: String, trim: true, maxlength: 160 },
    status: { type: String, enum: ["Active", "Hidden"], default: "Active" },
    displayOrder: { type: Number, default: 0 },
    seoTitle: { type: String, trim: true, maxlength: 180 },
    seoDescription: { type: String, trim: true, maxlength: 500 }
  },
  { timestamps: true }
);

categorySchema.index({ name: "text", description: "text", section: "text" });
categorySchema.index({ status: 1, displayOrder: 1 });

export const Category = mongoose.model("Category", categorySchema);

function isSafeMediaLink(value) {
  return !value || value.startsWith("/") || value.startsWith("https://");
}
