import mongoose from "mongoose";

const branchSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    address: { type: String, required: true, trim: true, maxlength: 500 },
    phone: { type: String, trim: true, maxlength: 32 },
    email: { type: String, lowercase: true, trim: true, maxlength: 254 },
    mapLink: {
      type: String,
      trim: true,
      maxlength: 1000,
      validate: { validator: isSafeExternalUrl, message: "Map link must use https://" }
    },
    status: { type: String, enum: ["Active", "Inactive", "Holiday"], default: "Active" },
    isDefault: { type: Boolean, default: false },
    deliveryZones: {
      type: [{
        name: { type: String, required: true, trim: true, maxlength: 120 },
        city: { type: String, trim: true, maxlength: 120 },
        fee: { type: Number, default: 0, min: 0 },
        active: { type: Boolean, default: true }
      }],
      validate: { validator: maxItems(300), message: "A branch cannot have more than 300 delivery zones" }
    }
  },
  { timestamps: true }
);

branchSchema.index({ status: 1, isDefault: -1 });
branchSchema.index({ name: "text", code: "text", address: "text" });

export const Branch = mongoose.model("Branch", branchSchema);

function isSafeExternalUrl(value) {
  return !value || value.startsWith("https://");
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
