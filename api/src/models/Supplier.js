import mongoose from "mongoose";

const supplierSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    contactPerson: { type: String, trim: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 32 },
    email: { type: String, lowercase: true, trim: true, maxlength: 254 },
    address: { type: String, trim: true, maxlength: 1000 },
    suppliedProducts: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
      validate: { validator: maxItems(5000), message: "Supplier cannot link more than 5000 products" }
    },
    notes: { type: String, trim: true, maxlength: 5000 },
    status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
    internalNotes: {
      type: [
      {
        note: { type: String, maxlength: 2000 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        createdAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "Supplier cannot contain more than 200 internal notes" }
    },
    contactLink: {
      type: String,
      trim: true,
      maxlength: 1000,
      validate: {
        validator: (value) => !value || value.startsWith("https://"),
        message: "Supplier contact link must use https://"
      }
    }
  },
  { timestamps: true }
);

supplierSchema.index({ name: "text", contactPerson: "text", phone: "text", email: "text" });
supplierSchema.index({ status: 1 });

export const Supplier = mongoose.model("Supplier", supplierSchema);

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
