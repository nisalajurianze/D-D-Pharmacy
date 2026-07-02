import mongoose from "mongoose";

const stockMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    variantId: mongoose.Schema.Types.ObjectId,
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
    branchInventory: { type: mongoose.Schema.Types.ObjectId, ref: "BranchInventory" },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    changeAmount: { type: Number, required: true },
    reason: { type: String, trim: true, maxlength: 500 },
    admin: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    linkedOrder: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    linkedPurchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: "PurchaseOrder" }
  },
  { timestamps: true }
);

stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ admin: 1, createdAt: -1 });
stockMovementSchema.index({ linkedPurchaseOrder: 1, createdAt: -1 });
stockMovementSchema.index({ branch: 1, createdAt: -1 });

export const StockMovement = mongoose.model("StockMovement", stockMovementSchema);
