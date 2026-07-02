import mongoose from "mongoose";

const contentBlockSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, maxlength: 160 },
    type: {
      type: String,
      enum: [
        "home_hero",
        "announcement",
        "footer",
        "about",
        "privacy",
        "terms",
        "contact",
        "section_order",
        "cta",
        "social_links",
        "opening_hours"
      ],
      required: true
    },
    title: { type: String, trim: true, maxlength: 300 },
    subtitle: { type: String, trim: true, maxlength: 1000 },
    body: { type: String, trim: true, maxlength: 50_000 },
    image: {
      url: safeMediaField(),
      publicId: { type: String, trim: true, maxlength: 300 },
      alt: { type: String, trim: true, maxlength: 300 }
    },
    foregroundImage: {
      url: safeMediaField(),
      publicId: { type: String, trim: true, maxlength: 300 },
      alt: { type: String, trim: true, maxlength: 300 }
    },
    foregroundProduct: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    foregroundLink: {
      type: String,
      trim: true,
      maxlength: 1000,
      validate: {
        validator: isSafeNavigationLink,
        message: "Foreground link must use an internal path or https://"
      }
    },
    cta: {
      text: { type: String, trim: true, maxlength: 120 },
      link: {
        type: String,
        trim: true,
        maxlength: 1000,
        validate: {
          validator: isSafeNavigationLink,
          message: "CTA link must use an internal path or https://"
        }
      }
    },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ["Active", "Draft", "Hidden"], default: "Active" },
    displayOrder: { type: Number, default: 0 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

contentBlockSchema.index({ type: 1, status: 1, displayOrder: 1 });
contentBlockSchema.pre("validate", function validateMixedNavigationLinks(next) {
  if (this.data?.foregroundLink && !isSafeNavigationLink(this.data.foregroundLink)) {
    this.invalidate("data.foregroundLink", "Foreground link must use an internal path or https://");
  }
  if (this.data?.foregroundImage?.url && !isSafeNavigationLink(this.data.foregroundImage.url)) {
    this.invalidate("data.foregroundImage.url", "Foreground image URL must use an internal path or https://");
  }
  if (JSON.stringify(this.data || {}).length > 50_000) {
    this.invalidate("data", "Content data cannot exceed 50000 characters");
  }
  next();
});

export const ContentBlock = mongoose.model("ContentBlock", contentBlockSchema);

function isSafeNavigationLink(value) {
  return !value || value.startsWith("/") || value.startsWith("https://");
}

function safeMediaField() {
  return {
    type: String,
    trim: true,
    maxlength: 1000,
    validate: { validator: isSafeNavigationLink, message: "Image URL must use an internal path or https://" }
  };
}
