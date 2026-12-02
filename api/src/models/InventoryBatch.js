import mongoose from "mongoose";

const inventoryBatchSchema = new mongoose.Schema(
  {
    batchNumber: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true
    },
    variantId: {
      type: mongoose.Schema.Types.ObjectId
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier"
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
      index: true
    },
    receivedDate: {
      type: Date,
      default: Date.now
    },
    expiryDate: {
      type: Date,
      required: true,
      index: true // index for FEFO (First Expiry, First Out) sorting
    },
    quantity: {
      type: Number,
      required: true,
      min: 0
    },
    initialQuantity: {
      type: Number,
      required: true,
      min: 0
    },
    reservedQuantity: {
      type: Number,
      default: 0,
      min: 0
    },
    storageCondition: {
      type: String,
      default: "Room Temperature"
    },
    recallState: {
      type: String,
      enum: ["normal", "recalled"],
      default: "normal",
      index: true
    },
    status: {
      type: String,
      enum: ["active", "expired", "quarantined"],
      default: "active",
      index: true
    }
  },
  {
    timestamps: true,
    collection: "inventory_batches"
  }
);

// Helper to check if batch is expired
inventoryBatchSchema.methods.checkExpiry = function () {
  if (this.expiryDate <= new Date()) {
    this.status = "expired";
  }
  return this.status;
};

export const InventoryBatch = mongoose.model("InventoryBatch", inventoryBatchSchema);
