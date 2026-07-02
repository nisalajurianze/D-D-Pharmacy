import mongoose from "mongoose";

const availabilityRequestSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    name: { type: String, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 32 },
    status: { type: String, enum: ["Requested", "Notified", "Closed"], default: "Requested" },
    notifiedAt: Date
  },
  { timestamps: true }
);

availabilityRequestSchema.index({ product: 1, status: 1 });
availabilityRequestSchema.index({ customer: 1, createdAt: -1 });

export const AvailabilityRequest = mongoose.model("AvailabilityRequest", availabilityRequestSchema);
