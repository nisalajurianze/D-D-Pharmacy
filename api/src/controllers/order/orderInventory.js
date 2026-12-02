import { Product } from "../../models/Product.js";
import { StockMovement } from "../../models/StockMovement.js";
import { Branch } from "../../models/Branch.js";
import { BranchInventory } from "../../models/BranchInventory.js";
import { User } from "../../models/User.js";
import { Coupon } from "../../models/Coupon.js";
import { Order } from "../../models/Order.js";
import { getStockStatus } from "../../utils/stock.js";
import { ApiError } from "../../utils/ApiError.js";

export async function saveAndReserveInventory(order, adminId = null) {
  try {
    await order.save();
    await deductStockForOrder(order, adminId);
    await markInventoryDeducted(order);
  } catch (error) {
    await discardFailedCheckout(order);
    throw error;
  }
}

/**
 * Deduct stock for each item in an order using atomic operations.
 * SEC-01: Prevents race conditions by using findOneAndUpdate with $inc and $gte constraint,
 * ensuring inventory records are never oversold under concurrent checkout events.
 */
export async function deductStockForOrder(order, adminId = null) {
  const deductedItems = [];
  try {
    const movementDocs = [];

    for (const item of order.items) {
      const updatedProduct = item.variantId
        ? await Product.findOneAndUpdate(
            { _id: item.product, variants: { $elemMatch: { _id: item.variantId, stockQuantity: { $gte: item.quantity } } } },
            { $inc: { "variants.$.stockQuantity": -item.quantity, stockQuantity: -item.quantity, soldCount: item.quantity } },
            { new: true }
          )
        : await Product.findOneAndUpdate(
            { _id: item.product, stockQuantity: { $gte: item.quantity } },
            { $inc: { stockQuantity: -item.quantity, soldCount: item.quantity } },
            { new: true }
          );

      if (!updatedProduct) {
        throw new ApiError(409, `Stock changed while checking out "${item.name}". Refresh your cart and try again.`);
      }
      const deductedItem = { item, branchInventoryDeducted: false };
      deductedItems.push(deductedItem);
      updatedProduct.stockStatus = getStockStatus(updatedProduct.stockQuantity, updatedProduct.lowStockThreshold);
      const updatedVariant = item.variantId ? updatedProduct.variants.id(item.variantId) : null;
      if (updatedVariant) updatedVariant.stockStatus = getStockStatus(updatedVariant.stockQuantity, updatedProduct.lowStockThreshold);
      await updatedProduct.save();
      if (item.branchInventoryReserved) {
        await deductBranchInventoryItem(item);
        deductedItem.branchInventoryDeducted = true;
      }

      movementDocs.push({
        product: updatedProduct._id,
        variantId: item.variantId,
        branch: order.branch,
        branchInventory: item.branchInventory,
        previousStock: updatedProduct.stockQuantity + item.quantity,
        newStock: updatedProduct.stockQuantity,
        changeAmount: -item.quantity,
        reason: `Order ${order.orderNumber}`,
        admin: adminId,
        linkedOrder: order._id
      });
    }

    if (movementDocs.length > 0) {
      await StockMovement.insertMany(movementDocs);
    }
  } catch (err) {
    console.error(`Stock deduction failed for order ${order.orderNumber}:`, err.message);
    await Promise.all(deductedItems.map(({ item, branchInventoryDeducted }) => restoreDeductedItem(item, branchInventoryDeducted)));
    throw err;
  }
}

export async function restoreDeductedItem(item, restoreBranchInventory = false) {
  const product = item.variantId
    ? await Product.findOneAndUpdate(
      { _id: item.product, "variants._id": item.variantId },
      { $inc: { "variants.$.stockQuantity": item.quantity, stockQuantity: item.quantity, soldCount: -item.quantity } },
      { new: true }
    )
    : await Product.findByIdAndUpdate(
      item.product,
      { $inc: { stockQuantity: item.quantity, soldCount: -item.quantity } },
      { new: true }
    );
  if (!product) return;
  product.stockStatus = getStockStatus(product.stockQuantity, product.lowStockThreshold);
  const variant = item.variantId ? product.variants.id(item.variantId) : null;
  if (variant) variant.stockStatus = getStockStatus(variant.stockQuantity, product.lowStockThreshold);
  await product.save();
  if (restoreBranchInventory && item.branchInventory) {
    await restoreBranchInventoryItem(item);
  }
}

export async function discardFailedCheckout(order) {
  await order.deleteOne();
  if (order.loyaltyPointsRedeemed > 0 && order.customer) {
    await User.findByIdAndUpdate(order.customer, { $inc: { loyaltyPoints: order.loyaltyPointsRedeemed } });
  }
  if (order.coupon?.code) {
    await Coupon.updateOne({ code: order.coupon.code, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
  }
}

export async function markInventoryDeducted(order) {
  order.inventoryDeducted = true;
  order.inventoryDeductedAt = new Date();
  order.inventoryRestockClaimedAt = undefined;
  order.inventoryRestockedAt = undefined;
  await order.save();
}

export function shouldRestockReservedInventory(order) {
  if (order.inventoryRestockedAt) return false;
  if (order.inventoryDeducted === true) return true;
  // Orders created before inventory tracking was added already deducted online checkout stock.
  return order.inventoryDeducted == null && order.createdByAdmin !== true;
}

export async function restockReservedOrderItems(order, adminId = null, reason = "Order cancelled") {
  if (!shouldRestockReservedInventory(order)) return;
  if (order.inventoryDeducted === true) {
    const claimTime = new Date();
    const claimedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        inventoryDeducted: true,
        inventoryRestockedAt: { $exists: false },
        inventoryRestockClaimedAt: { $exists: false }
      },
      { $set: { inventoryRestockClaimedAt: claimTime } },
      { new: true }
    );
    if (!claimedOrder) return;
    try {
      await restockOrderItems(claimedOrder, adminId, reason);
      const completedAt = new Date();
      await Order.updateOne(
        { _id: order._id, inventoryRestockClaimedAt: claimTime },
        {
          $set: { inventoryDeducted: false, inventoryRestockedAt: completedAt },
          $unset: { inventoryRestockClaimedAt: 1 }
        }
      );
      order.inventoryDeducted = false;
      order.inventoryRestockedAt = completedAt;
      order.inventoryRestockClaimedAt = undefined;
    } catch (error) {
      await Order.updateOne(
        { _id: order._id, inventoryRestockClaimedAt: claimTime },
        { $unset: { inventoryRestockClaimedAt: 1 } }
      );
      throw error;
    }
    return;
  }

  // Compatibility path for orders created before inventory tracking existed.
  await restockOrderItems(order, adminId, reason);
  order.inventoryDeducted = false;
  order.inventoryRestockedAt = new Date();
  await order.save();
}

export async function restockOrderItems(order, adminId = null, reason = "Order cancelled") {
  const movementDocs = [];

  for (const item of order.items || []) {
    if (!item.product || !item.quantity) continue;
    const updatedProduct = item.variantId
      ? await Product.findOneAndUpdate(
          { _id: item.product, "variants._id": item.variantId },
          { $inc: { "variants.$.stockQuantity": item.quantity, stockQuantity: item.quantity, soldCount: -item.quantity } },
          { new: true }
        )
      : await Product.findByIdAndUpdate(
          item.product,
          { $inc: { stockQuantity: item.quantity, soldCount: -item.quantity } },
          { new: true }
        );
    if (!updatedProduct) continue;
    updatedProduct.soldCount = Math.max(Number(updatedProduct.soldCount || 0), 0);
    updatedProduct.stockStatus = getStockStatus(updatedProduct.stockQuantity, updatedProduct.lowStockThreshold);
    const updatedVariant = item.variantId ? updatedProduct.variants.id(item.variantId) : null;
    if (updatedVariant) updatedVariant.stockStatus = getStockStatus(updatedVariant.stockQuantity, updatedProduct.lowStockThreshold);
    await updatedProduct.save();
    if (item.branchInventoryReserved && item.branchInventory) {
      await restoreBranchInventoryItem(item);
    }
    movementDocs.push({
      product: updatedProduct._id,
      variantId: item.variantId,
      branch: order.branch,
      branchInventory: item.branchInventory,
      previousStock: Math.max(updatedProduct.stockQuantity - item.quantity, 0),
      newStock: updatedProduct.stockQuantity,
      changeAmount: item.quantity,
      reason,
      admin: adminId,
      linkedOrder: order._id
    });
  }

  if (movementDocs.length) {
    try {
      await StockMovement.insertMany(movementDocs);
    } catch (error) {
      // Inventory is already restored. Do not make a later retry restock the same items twice.
      console.error(`Stock movement log failed after restoring order ${order.orderNumber}:`, error.message);
    }
  }
}

export async function deductBranchInventoryItem(item) {
  const branchInventory = await BranchInventory.findOneAndUpdate(
    { _id: item.branchInventory, stockQuantity: { $gte: item.quantity } },
    { $inc: { stockQuantity: -item.quantity } },
    { new: true }
  );
  if (!branchInventory) {
    throw new ApiError(409, `Branch stock changed while checking out "${item.name}". Refresh your cart and try again.`);
  }
  branchInventory.stockStatus = getStockStatus(branchInventory.stockQuantity, branchInventory.lowStockThreshold);
  await branchInventory.save();
}

export async function restoreBranchInventoryItem(item) {
  const branchInventory = await BranchInventory.findByIdAndUpdate(
    item.branchInventory,
    { $inc: { stockQuantity: item.quantity } },
    { new: true }
  );
  if (!branchInventory) return;
  branchInventory.stockStatus = getStockStatus(branchInventory.stockQuantity, branchInventory.lowStockThreshold);
  await branchInventory.save();
}

export function branchInventoryKey(productId, variantId) {
  return `${productId}:${variantId || ""}`;
}

export async function resolveCheckoutBranch(preferredBranch) {
  if (preferredBranch) {
    const activeBranch = await Branch.findOne({ _id: preferredBranch, status: "Active" }).select("_id");
    if (!activeBranch) throw new ApiError(400, "Selected branch is not available");
    return activeBranch._id;
  }
  const defaultBranch = await Branch.findOne({ status: "Active" }).sort("-isDefault createdAt").select("_id");
  return defaultBranch?._id;
}
