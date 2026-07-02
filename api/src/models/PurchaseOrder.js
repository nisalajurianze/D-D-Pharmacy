import mongoose from "mongoose";

const purchaseOrderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    variantId: mongoose.Schema.Types.ObjectId,
    quantity: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, default: 0, min: 0 },
    receivedQuantity: { type: Number, default: 0, min: 0 }
  },
  { _id: true }
);

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier" },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
    status: {
      type: String,
      enum: ["Draft", "Sent", "Partially Received", "Received", "Cancelled"],
      default: "Draft"
    },
    expectedAt: Date,
    receivedAt: Date,
    items: { type: [purchaseOrderItemSchema], validate: { validator: maxItems(200), message: "Purchase orders cannot contain more than 200 items" } },
    notes: { type: String, trim: true, maxlength: 2000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

purchaseOrderSchema.index({ poNumber: "text", notes: "text" });
purchaseOrderSchema.index({ status: 1, supplier: 1, expectedAt: 1 });
purchaseOrderSchema.pre("validate", function validateReceivedQuantities(next) {
  for (const item of this.items || []) {
    if (!Number.isInteger(item.quantity) || !Number.isInteger(item.receivedQuantity) || item.receivedQuantity > item.quantity) {
      this.invalidate("items", "Purchase-order quantities must be whole numbers and received quantity cannot exceed ordered quantity");
      break;
    }
  }
  next();
});

export const PurchaseOrder = mongoose.model("PurchaseOrder", purchaseOrderSchema);

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
