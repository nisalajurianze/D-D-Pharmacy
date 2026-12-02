import { InventoryBatch } from "../models/InventoryBatch.js";
import { ApiError } from "../utils/ApiError.js";

/**
 * Service to manage batch/lot level inventory operations,
 * including FEFO (First Expiry, First Out) allocation and recalls.
 */
export async function allocateBatchStock(productId, variantId, branchId, requestedQty) {
  // Find all active, non-recalled, non-expired batches at the branch level
  // Sorted by expiryDate (ascending) to enforce FEFO allocation
  const query = {
    product: productId,
    branch: branchId,
    status: "active",
    recallState: "normal",
    expiryDate: { $gt: new Date() },
    quantity: { $gt: 0 }
  };

  if (variantId) {
    query.variantId = variantId;
  }

  const batches = await InventoryBatch.find(query).sort({ expiryDate: 1 });

  let totalAvailable = 0;
  for (const batch of batches) {
    totalAvailable += (batch.quantity - batch.reservedQuantity);
  }

  if (totalAvailable < requestedQty) {
    throw new ApiError(
      409,
      `Insufficient trace-certified batch inventory for product. Required: ${requestedQty}, Available: ${totalAvailable}`
    );
  }

  let remainingToAllocate = requestedQty;
  const allocations = [];

  for (const batch of batches) {
    if (remainingToAllocate <= 0) break;

    const allocatable = batch.quantity - batch.reservedQuantity;
    if (allocatable <= 0) continue;

    const allocatedAmount = Math.min(allocatable, remainingToAllocate);
    batch.quantity -= allocatedAmount;
    await batch.save();

    allocations.push({
      batchId: batch._id,
      batchNumber: batch.batchNumber,
      quantity: allocatedAmount
    });

    remainingToAllocate -= allocatedAmount;
  }

  return allocations;
}

/**
 * Rollback a previously allocated batch list (e.g. if transaction fails)
 */
export async function rollbackBatchAllocation(allocations) {
  for (const alloc of allocations) {
    await InventoryBatch.findByIdAndUpdate(
      alloc.batchId,
      { $inc: { quantity: alloc.quantity } }
    );
  }
}

/**
 * Recall an entire batch/lot number, preventing any further allocation
 */
export async function recallBatchNumber(batchNumber) {
  const result = await InventoryBatch.updateMany(
    { batchNumber },
    { $set: { recallState: "recalled" } }
  );

  return {
    success: true,
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount
  };
}
