import { z } from "zod";
import { Branch } from "../models/Branch.js";
import { BranchInventory } from "../models/BranchInventory.js";
import { Product } from "../models/Product.js";
import { StockMovement } from "../models/StockMovement.js";
import { cache } from "../config/cache.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { lockBranchAllocationProduct } from "../utils/branchAllocationLock.js";
import { withProductionTransaction } from "../utils/mongoTransaction.js";

const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const optionalDateSchema = z.union([
  z.string().trim().max(40).refine((value) => !Number.isNaN(new Date(value).getTime()), "Enter a valid expiry date"),
  z.literal(""),
  z.null()
]).optional();

export const createBranchInventorySchema = z.object({
  body: z.object({
    branch: objectIdSchema,
    product: objectIdSchema,
    variantId: z.union([objectIdSchema, z.literal(""), z.null()]).optional(),
    stockQuantity: z.number().int().min(0).max(10_000_000).optional(),
    lowStockThreshold: z.number().int().min(0).max(1_000_000).optional(),
    batchNumber: z.string().trim().max(120).optional(),
    expiryDate: optionalDateSchema,
    notes: z.string().trim().max(1000).optional(),
    reason: z.string().trim().max(500).optional()
  }).strict()
});

export const updateBranchInventorySchema = z.object({
  body: z.object({
    stockQuantity: z.number().int().min(0).max(10_000_000).optional(),
    lowStockThreshold: z.number().int().min(0).max(1_000_000).optional(),
    batchNumber: z.string().trim().max(120).optional(),
    expiryDate: optionalDateSchema,
    notes: z.string().trim().max(1000).optional(),
    reason: z.string().trim().max(500).optional()
  }).strict().refine((body) => Object.keys(body).some((key) => key !== "reason"), "Enter at least one branch inventory update")
});

export const createBranchInventory = asyncHandler(async (req, res) => {
  const inventory = await withProductionTransaction(() => createBranchInventoryData(req));
  invalidateInventoryCaches();
  res.status(201).json({ success: true, data: inventory });
});

async function createBranchInventoryData(req) {
  const body = req.validated.body;
  const branch = await Branch.exists({ _id: body.branch, status: "Active" });
  if (!branch) throw new ApiError(400, "Select an active branch");

  await lockBranchAllocationProduct(body.product);
  const product = await Product.findById(body.product).select("name variants stockQuantity");
  if (!product) throw new ApiError(400, "Select an existing product");
  const variantId = normalizeVariantId(body.variantId);
  validateVariantSelection(product, variantId);
  if (await BranchInventory.exists({ branch: body.branch, product: body.product, variantId })) {
    throw new ApiError(409, "This branch stock allocation already exists");
  }

  const stockQuantity = body.stockQuantity || 0;
  await ensureAllocationCapacity({ product, variantId, stockQuantity });

  const inventory = await BranchInventory.create({
    branch: body.branch,
    product: body.product,
    variantId,
    stockQuantity,
    lowStockThreshold: body.lowStockThreshold,
    batchNumber: body.batchNumber,
    expiryDate: normalizeDate(body.expiryDate),
    notes: body.notes
  });

  if (stockQuantity > 0) {
    await writeAllocationMovement(inventory, req.user?._id, 0, stockQuantity, body.reason || "Created branch stock allocation");
  }
  return inventory;
}

export const updateBranchInventory = asyncHandler(async (req, res) => {
  const inventory = await withProductionTransaction(() => updateBranchInventoryData(req));
  invalidateInventoryCaches();
  res.json({ success: true, data: inventory });
});

async function updateBranchInventoryData(req) {
  const body = req.validated.body;
  const inventory = await BranchInventory.findById(req.params.id);
  if (!inventory) throw new ApiError(404, "Branch inventory record not found");

  await lockBranchAllocationProduct(inventory.product);
  const previousStock = inventory.stockQuantity;
  if (body.stockQuantity !== undefined && body.stockQuantity !== previousStock) {
    const product = await Product.findById(inventory.product).select("name variants stockQuantity");
    if (!product) throw new ApiError(400, "Linked product was not found");
    await ensureAllocationCapacity({
      product,
      variantId: inventory.variantId,
      stockQuantity: body.stockQuantity,
      excludeId: inventory._id
    });
    inventory.stockQuantity = body.stockQuantity;
  }
  if (body.lowStockThreshold !== undefined) inventory.lowStockThreshold = body.lowStockThreshold;
  if (body.batchNumber !== undefined) inventory.batchNumber = body.batchNumber;
  if (body.expiryDate !== undefined) inventory.expiryDate = normalizeDate(body.expiryDate);
  if (body.notes !== undefined) inventory.notes = body.notes;
  await inventory.save();

  if (inventory.stockQuantity !== previousStock) {
    await writeAllocationMovement(
      inventory,
      req.user?._id,
      previousStock,
      inventory.stockQuantity,
      body.reason || "Adjusted branch stock allocation"
    );
  }
  return inventory;
}

export const deleteEmptyBranchInventory = asyncHandler(async (req, res) => {
  const id = await withProductionTransaction(() => deleteEmptyBranchInventoryData(req));
  invalidateInventoryCaches();
  res.json({ success: true, data: { id } });
});

async function deleteEmptyBranchInventoryData(req) {
  const inventory = await BranchInventory.findById(req.params.id);
  if (!inventory) throw new ApiError(404, "Branch inventory record not found");
  await lockBranchAllocationProduct(inventory.product);
  if (inventory.stockQuantity !== 0) {
    throw new ApiError(400, "Set branch stock to zero before deleting this allocation");
  }
  await inventory.deleteOne();
  return req.params.id;
}

async function ensureAllocationCapacity({ product, variantId, stockQuantity, excludeId }) {
  const match = {
    product: product._id,
    variantId: variantId || null
  };
  if (excludeId) match._id = { $ne: excludeId };
  const allocated = await BranchInventory.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: "$stockQuantity" } } }
  ]);
  const availableStock = variantId
    ? product.variants.id(variantId)?.stockQuantity
    : product.stockQuantity;
  if ((allocated[0]?.total || 0) + stockQuantity > availableStock) {
    throw new ApiError(400, `Branch allocations cannot exceed the ${availableStock || 0} units available in global stock`);
  }
}

function validateVariantSelection(product, variantId) {
  if (product.variants?.length && !variantId) {
    throw new ApiError(400, "Select a product pack for products with variants");
  }
  if (variantId && !product.variants?.id(variantId)) {
    throw new ApiError(400, "Selected product pack was not found");
  }
}

function normalizeVariantId(value) {
  return value || null;
}

function normalizeDate(value) {
  return value ? new Date(value) : undefined;
}

function writeAllocationMovement(inventory, admin, previousStock, newStock, reason) {
  return StockMovement.create({
    product: inventory.product,
    variantId: inventory.variantId,
    branch: inventory.branch,
    branchInventory: inventory._id,
    previousStock,
    newStock,
    changeAmount: newStock - previousStock,
    reason,
    admin
  });
}

function invalidateInventoryCaches() {
  cache.invalidatePattern("/products");
  cache.invalidatePattern("/dashboard");
  cache.invalidatePattern("/analytics");
}
