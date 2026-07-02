import { z } from "zod";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { Product } from "../models/Product.js";
import { StockMovement } from "../models/StockMovement.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getStockStatus } from "../utils/stock.js";
import { cache } from "../config/cache.js";
import { Branch } from "../models/Branch.js";
import { BranchInventory } from "../models/BranchInventory.js";
import { withProductionTransaction } from "../utils/mongoTransaction.js";

const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const optionalObjectIdSchema = z.union([objectIdSchema, z.literal("")]).optional();
const purchaseOrderItemInputSchema = z.object({
  product: objectIdSchema,
  variantId: optionalObjectIdSchema,
  quantity: z.number().int().positive().max(100_000),
  unitCost: z.number().min(0).max(1_000_000_000).optional()
}).strict();
const optionalDateSchema = z.union([
  z.string().trim().max(40).refine((value) => !Number.isNaN(new Date(value).getTime()), "Enter a valid expected date"),
  z.literal("")
]).optional();

export const createPurchaseOrderSchema = z.object({
  body: z.object({
    poNumber: z.string().trim().min(1).max(80),
    supplier: optionalObjectIdSchema,
    branch: optionalObjectIdSchema,
    status: z.enum(["Draft", "Sent"]).optional(),
    expectedAt: optionalDateSchema,
    items: z.array(purchaseOrderItemInputSchema).min(1).max(200),
    notes: z.string().trim().max(2000).optional()
  }).strict()
});

export const updatePurchaseOrderSchema = z.object({
  body: z.object({
    poNumber: z.string().trim().min(1).max(80).optional(),
    supplier: optionalObjectIdSchema,
    branch: optionalObjectIdSchema,
    status: z.enum(["Draft", "Sent", "Cancelled"]).optional(),
    expectedAt: optionalDateSchema,
    items: z.array(purchaseOrderItemInputSchema).min(1).max(200).optional(),
    notes: z.string().trim().max(2000).optional()
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one purchase-order update")
});

export const receivePurchaseOrderSchema = z.object({
  body: z.object({
    items: z.array(z.object({
      itemId: objectIdSchema,
      quantity: z.number().int().positive().max(100_000)
    }).strict()).max(200).optional()
  }).strict()
});

export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const data = await normalizedPurchaseOrderInput(req.validated.body);
  const purchaseOrder = await PurchaseOrder.create({ ...data, createdBy: req.user._id });
  res.status(201).json({ success: true, data: purchaseOrder });
});

export const updatePurchaseOrder = asyncHandler(async (req, res) => {
  const purchaseOrder = await PurchaseOrder.findById(req.params.id);
  if (!purchaseOrder) throw new ApiError(404, "Purchase order not found");
  if (["Received", "Cancelled"].includes(purchaseOrder.status)) {
    throw new ApiError(400, `Purchase order cannot be edited while ${purchaseOrder.status.toLowerCase()}`);
  }
  if (req.validated.body.items && purchaseOrder.items.some((item) => item.receivedQuantity > 0)) {
    throw new ApiError(400, "Purchase-order items cannot change after receiving has started");
  }
  if (purchaseOrder.status === "Partially Received" && req.validated.body.status && req.validated.body.status !== "Cancelled") {
    throw new ApiError(400, "A partially received purchase order can only be cancelled or completed through receiving");
  }

  Object.assign(purchaseOrder, await normalizedPurchaseOrderInput(req.validated.body));
  await purchaseOrder.save();
  res.json({ success: true, data: purchaseOrder });
});

export const deleteDraftPurchaseOrder = asyncHandler(async (req, res) => {
  const purchaseOrder = await PurchaseOrder.findById(req.params.id);
  if (!purchaseOrder) throw new ApiError(404, "Purchase order not found");
  if (purchaseOrder.status !== "Draft" || purchaseOrder.items.some((item) => item.receivedQuantity > 0)) {
    throw new ApiError(400, "Only untouched draft purchase orders can be deleted");
  }
  await purchaseOrder.deleteOne();
  res.json({ success: true, data: { id: req.params.id } });
});

export const receivePurchaseOrder = asyncHandler(async (req, res) => {
  const updatedPurchaseOrder = await withProductionTransaction(() => receivePurchaseOrderData(req));
  cache.invalidatePattern("/products");
  cache.invalidatePattern("/home");
  cache.invalidatePattern("/dashboard");
  res.json({ success: true, data: updatedPurchaseOrder });
});

async function receivePurchaseOrderData(req) {
  const purchaseOrder = await PurchaseOrder.findById(req.params.id);
  if (!purchaseOrder) throw new ApiError(404, "Purchase order not found");
  if (["Received", "Cancelled"].includes(purchaseOrder.status)) {
    throw new ApiError(400, `Purchase order cannot be received while ${purchaseOrder.status.toLowerCase()}`);
  }

  const requested = new Map((req.validated.body.items || []).map((item) => [item.itemId, item.quantity]));
  const receiving = [];

  for (const item of purchaseOrder.items) {
    const remaining = item.quantity - item.receivedQuantity;
    const quantity = requested.size ? Number(requested.get(String(item._id)) || 0) : remaining;
    if (!quantity) continue;
    if (quantity > remaining) throw new ApiError(400, `Receive quantity exceeds the remaining quantity for item ${item._id}`);
    receiving.push({ item, quantity });
  }

  if (!receiving.length) throw new ApiError(400, "No purchase-order quantities are available to receive");

  for (const { item, quantity } of receiving) {
    const sourceProduct = await Product.findById(item.product).select("variants");
    if (!sourceProduct) throw new ApiError(404, `Product not found for purchase-order item ${item._id}`);
    if (sourceProduct.variants?.length && !item.variantId) {
      throw new ApiError(400, `Select a product pack before receiving purchase-order item ${item._id}`);
    }
    if (item.variantId && !sourceProduct.variants?.id(item.variantId)) {
      throw new ApiError(400, `Product pack not found for purchase-order item ${item._id}`);
    }

    const claim = await PurchaseOrder.updateOne(
      { _id: purchaseOrder._id, items: { $elemMatch: { _id: item._id, receivedQuantity: item.receivedQuantity } } },
      { $inc: { "items.$.receivedQuantity": quantity } }
    );
    if (!claim.modifiedCount) throw new ApiError(409, "Purchase-order quantities changed. Refresh and try again.");

    let incrementedProduct = null;
    let incrementedBranchInventory = null;
    try {
      const product = item.variantId
        ? await Product.findOneAndUpdate(
            { _id: item.product, "variants._id": item.variantId },
            { $inc: { "variants.$.stockQuantity": quantity, stockQuantity: quantity } },
            { new: true }
          )
        : await Product.findByIdAndUpdate(item.product, { $inc: { stockQuantity: quantity } }, { new: true });
      if (!product) throw new ApiError(404, `Product not found for purchase-order item ${item._id}`);
      incrementedProduct = product;
      const previousStock = product.stockQuantity - quantity;
      product.stockStatus = getStockStatus(product.stockQuantity, product.lowStockThreshold);
      await product.save();
      if (purchaseOrder.branch) {
        incrementedBranchInventory = await incrementBranchInventory(
          purchaseOrder.branch,
          item.product,
          item.variantId,
          quantity
        );
      }
      await StockMovement.create({
        product: product._id,
        variantId: item.variantId,
        branch: purchaseOrder.branch,
        branchInventory: incrementedBranchInventory?._id,
        previousStock,
        newStock: product.stockQuantity,
        changeAmount: quantity,
        reason: `Purchase order ${purchaseOrder.poNumber} received`,
        admin: req.user._id,
        linkedPurchaseOrder: purchaseOrder._id
      });
    } catch (error) {
      if (incrementedProduct) {
        if (item.variantId) {
          await Product.updateOne(
            { _id: item.product, "variants._id": item.variantId },
            { $inc: { "variants.$.stockQuantity": -quantity, stockQuantity: -quantity } }
          );
        } else {
          await Product.updateOne({ _id: item.product }, { $inc: { stockQuantity: -quantity } });
        }
      }
      if (incrementedBranchInventory) {
        await decrementBranchInventory(incrementedBranchInventory._id, quantity);
      }
      await PurchaseOrder.updateOne(
        { _id: purchaseOrder._id, "items._id": item._id },
        { $inc: { "items.$.receivedQuantity": -quantity } }
      );
      await refreshPurchaseOrderStatus(purchaseOrder._id);
      throw error;
    }
    await refreshPurchaseOrderStatus(purchaseOrder._id);
  }

  const updatedPurchaseOrder = await refreshPurchaseOrderStatus(purchaseOrder._id);
  return updatedPurchaseOrder;
}

async function refreshPurchaseOrderStatus(purchaseOrderId) {
  const updatedPurchaseOrder = await PurchaseOrder.findById(purchaseOrderId);
  if (!updatedPurchaseOrder) throw new ApiError(404, "Purchase order not found");
  const fullyReceived = updatedPurchaseOrder.items.every((item) => item.receivedQuantity >= item.quantity);
  const partiallyReceived = updatedPurchaseOrder.items.some((item) => item.receivedQuantity > 0);
  if (fullyReceived) {
    updatedPurchaseOrder.status = "Received";
    updatedPurchaseOrder.receivedAt ||= new Date();
  } else if (partiallyReceived) {
    updatedPurchaseOrder.status = "Partially Received";
    updatedPurchaseOrder.receivedAt = undefined;
  } else if (updatedPurchaseOrder.status === "Partially Received") {
    updatedPurchaseOrder.status = "Draft";
    updatedPurchaseOrder.receivedAt = undefined;
  }
  await updatedPurchaseOrder.save();
  return updatedPurchaseOrder;
}

async function normalizedPurchaseOrderInput(input) {
  const output = { ...input };
  if (input.supplier !== undefined) output.supplier = input.supplier || undefined;
  if (input.branch !== undefined) {
    output.branch = input.branch || undefined;
    if (output.branch && !(await Branch.exists({ _id: output.branch, status: "Active" }))) {
      throw new ApiError(400, "Purchase-order branch must be active");
    }
  }
  if (input.expectedAt !== undefined) output.expectedAt = input.expectedAt ? new Date(input.expectedAt) : undefined;
  if (input.items) {
    output.items = input.items.map((item) => ({
      product: item.product,
      variantId: item.variantId || undefined,
      quantity: item.quantity,
      unitCost: item.unitCost || 0
    }));
    await validatePurchaseOrderProducts(output.items);
  }
  return output;
}

async function incrementBranchInventory(branch, product, variantId, quantity) {
  let branchInventory = await findBranchInventory(branch, product, variantId);
  if (!branchInventory) {
    branchInventory = new BranchInventory({
      branch,
      product,
      variantId: variantId || null,
      stockQuantity: 0
    });
  }
  branchInventory.stockQuantity += quantity;
  await branchInventory.save();
  return branchInventory;
}

async function decrementBranchInventory(id, quantity) {
  const branchInventory = await BranchInventory.findById(id);
  if (!branchInventory) return;
  branchInventory.stockQuantity = Math.max(branchInventory.stockQuantity - quantity, 0);
  await branchInventory.save();
}

function findBranchInventory(branch, product, variantId) {
  const filter = { branch, product };
  if (variantId) filter.variantId = variantId;
  else filter.$or = [{ variantId: null }, { variantId: { $exists: false } }];
  return BranchInventory.findOne(filter);
}

async function validatePurchaseOrderProducts(items) {
  const products = await Product.find({ _id: { $in: items.map((item) => item.product) } }).select("variants");
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  for (const item of items) {
    const product = productMap.get(String(item.product));
    if (!product) throw new ApiError(400, "One or more purchase-order products do not exist");
    if (product.variants?.length && !item.variantId) {
      throw new ApiError(400, "Select a product pack for every variant-based purchase-order item");
    }
    if (item.variantId && !product.variants?.id(item.variantId)) {
      throw new ApiError(400, "One or more selected purchase-order product packs do not exist");
    }
  }
}
