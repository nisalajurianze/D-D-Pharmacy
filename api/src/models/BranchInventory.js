import mongoose from "mongoose";
import { stockStatuses } from "../constants/enums.js";

const branchInventorySchema = new mongoose.Schema(
  {
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    variantId: { type: mongoose.Schema.Types.ObjectId, default: null },
    stockQuantity: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    stockStatus: { type: String, enum: stockStatuses, default: "Available" },
    batchNumber: { type: String, trim: true, maxlength: 120 },
    expiryDate: Date,
    notes: { type: String, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

branchInventorySchema.pre("validate", function syncStatus(next) {
  if (this.stockQuantity <= 0) this.stockStatus = "Out of Stock";
  else if (this.stockQuantity <= this.lowStockThreshold) this.stockStatus = "Low Stock";
  else this.stockStatus = "Available";
  next();
});

branchInventorySchema.index({ branch: 1, product: 1, variantId: 1 }, { unique: true });
branchInventorySchema.index({ branch: 1, stockStatus: 1 });
branchInventorySchema.index({ expiryDate: 1 });

export const BranchInventory = mongoose.model("BranchInventory", branchInventorySchema);
