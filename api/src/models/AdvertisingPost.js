import mongoose from "mongoose";

const advertisingPostSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    subtitle: { type: String, trim: true, maxlength: 500 },
    image: {
      url: safeMediaField(),
      publicId: { type: String, trim: true, maxlength: 300 },
      alt: { type: String, trim: true, maxlength: 300 }
    },
    ctaText: { type: String, trim: true, maxlength: 120 },
    ctaLink: {
      type: String,
      trim: true,
      maxlength: 1000,
      validate: {
        validator: isSafeNavigationLink,
        message: "CTA link must use an internal path or https://"
      }
    },
    startsAt: Date,
    endsAt: Date,
    status: { type: String, enum: ["Active", "Draft", "Paused", "Expired"], default: "Draft" },
    displayOrder: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

advertisingPostSchema.index({ status: 1, startsAt: 1, endsAt: 1, displayOrder: 1 });
advertisingPostSchema.pre("validate", function validateDateRange(next) {
  if (this.startsAt && this.endsAt && this.startsAt > this.endsAt) {
    this.invalidate("endsAt", "Promotion end must be after its start");
  }
  next();
});

export const AdvertisingPost = mongoose.model("AdvertisingPost", advertisingPostSchema);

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
