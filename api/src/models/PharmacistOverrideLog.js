import mongoose from "mongoose";

const pharmacistOverrideLogSchema = new mongoose.Schema(
  {
    pharmacist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    overrideReason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },
    overriddenRule: {
      type: String,
      required: true,
      enum: [
        "QuantityLimitExceeded",
        "PrescriptionValidationBypass",
        "ControlledSubstanceOverride"
      ]
    }
  },
  {
    timestamps: true,
    collection: "pharmacist_override_logs"
  }
);

// Lock down modifications so overrides remain immutable audit trails
pharmacistOverrideLogSchema.pre("save", function (next) {
  if (!this.isNew) {
    return next(new Error("Pharmacist override logs are immutable and cannot be updated."));
  }
  next();
});

export const PharmacistOverrideLog = mongoose.model(
  "PharmacistOverrideLog",
  pharmacistOverrideLogSchema
);
