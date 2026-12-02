import { z } from "zod";
import { Product } from "../models/Product.js";
import { ProductQuestion } from "../models/ProductQuestion.js";
import { Category } from "../models/Category.js";
import { StockMovement } from "../models/StockMovement.js";
import { Supplier } from "../models/Supplier.js";
import { AvailabilityRequest } from "../models/AvailabilityRequest.js";
import { auditAction } from "../middleware/audit.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { buildTextSearch, didYouMean } from "../utils/search.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { getStockStatus } from "../utils/stock.js";
import { Review } from "../models/Review.js";
import { cache } from "../config/cache.js";
import { User } from "../models/User.js";
import { BranchInventory } from "../models/BranchInventory.js";
import { Branch } from "../models/Branch.js";
import { lockBranchAllocationProduct } from "../utils/branchAllocationLock.js";
import { withProductionTransaction } from "../utils/mongoTransaction.js";
import { createNotification } from "../services/notificationService.js";

export function filterSensitiveFields(product, isAdmin) {
  if (isAdmin) return product;
  const p = product.toObject ? product.toObject({ virtuals: true }) : { ...product };
  delete p.stockQuantity;
  delete p.lowStockThreshold;
  delete p.batchNumber;
  delete p.supplier;
  delete p.internalNotes;
  if (Array.isArray(p.variants)) {
    p.variants = p.variants.map(({ stockQuantity, ...variant }) => variant);
  }
  return p;
}

export const availabilityRequestSchema = z.object({
  body: z.object({
    name: z.string().trim().max(120).optional(),
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().trim().max(32).optional()
  }).strict()
});

export const adjustStockSchema = z.object({
  body: z.object({
    stockQuantity: z.number().int().min(0).max(10_000_000).optional(),
    changeAmount: z.number().int().min(-10_000_000).max(10_000_000).optional(),
    reason: z.string().trim().max(500).optional(),
    variantId: z.union([z.string().trim().regex(/^[a-f0-9]{24}$/i), z.literal("")]).optional(),
    orderId: z.string().trim().regex(/^[a-f0-9]{24}$/i).optional()
  }).strict().refine((body) => body.stockQuantity !== undefined || body.changeAmount !== undefined, {
    message: "Stock quantity or change amount is required"
  })
});

export const listProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = { isVisible: true };

  if (req.query.category) {
    if (!/^[a-f0-9]{24}$/i.test(String(req.query.category))) throw new ApiError(400, "Category filter is invalid");
    filters.category = req.query.category;
  }
  if (req.query.stockStatus) filters.stockStatus = req.query.stockStatus;
  if (req.query.brand) filters.brand = new RegExp(`^${escapeRegex(String(req.query.brand).slice(0, 160))}$`, "i");
  if (req.query.tag) filters.tags = String(req.query.tag).toLowerCase().slice(0, 80);
  if (req.query.available === "true") filters.stockQuantity = { $gt: 0 };
  if (req.query.offers === "true") filters.isSpecialOffer = true;
  if (req.query.featured === "true") filters.isFeatured = true;
  if (req.query.bestSelling === "true") filters.isBestSelling = true;
  if (req.query.minPrice || req.query.maxPrice) {
    filters.price = {};
    if (req.query.minPrice) filters.price.$gte = nonNegativeNumber(req.query.minPrice, "Minimum price");
    if (req.query.maxPrice) filters.price.$lte = nonNegativeNumber(req.query.maxPrice, "Maximum price");
    if (filters.price.$gte !== undefined && filters.price.$lte !== undefined && filters.price.$gte > filters.price.$lte) {
      throw new ApiError(400, "Minimum price cannot exceed maximum price");
    }
  }

  Object.assign(filters, buildTextSearch(req.query.search, ["name", "brand", "tags", "keywords", "description"], true));

  const sortMap = {
    newest: "-createdAt",
    price_asc: "price",
    price_desc: "-price",
    best_selling: "-soldCount",
    offers: "-isSpecialOffer -createdAt",
    rating: "-ratingAverage"
  };
  const sort = sortMap[req.query.sort] || "-createdAt";

  const [docs, total] = await Promise.all([
    Product.find(filters).populate("category", "name slug").sort(sort).skip(skip).limit(limit),
    Product.countDocuments(filters)
  ]);

  const isAdmin = req.user && req.user.role !== "Customer";
  const branchAdjustedDocs = await applyBranchAvailability(docs, req.query.branch);
  const cleanedDocs = branchAdjustedDocs.map(doc => filterSensitiveFields(doc, isAdmin));

  res.json({ success: true, data: paginatedResponse({ docs: cleanedDocs, total, page, limit }) });
});

export const productFilters = asyncHandler(async (_req, res) => {
  const [brands, tags, priceRange] = await Promise.all([
    Product.distinct("brand", { isVisible: true, brand: { $nin: [null, ""] } }),
    Product.distinct("tags", { isVisible: true }),
    Product.aggregate([
      { $match: { isVisible: true } },
      { $group: { _id: null, min: { $min: "$price" }, max: { $max: "$price" } } }
    ])
  ]);

  res.json({
    success: true,
    data: {
      brands: brands.filter(Boolean).sort((a, b) => a.localeCompare(b)),
      tags: tags.filter(Boolean).sort((a, b) => a.localeCompare(b)).slice(0, 40),
      priceRange: priceRange[0] || { min: 0, max: 0 }
    }
  });
});

export const getProduct = asyncHandler(async (req, res) => {
  const lookup = req.params.idOrSlug.match(/^[a-f\d]{24}$/i)
    ? { _id: req.params.idOrSlug }
    : { slug: req.params.idOrSlug };
  const product = await Product.findOne({ ...lookup, isVisible: true }).populate("category supplier", "name slug phone email");

  if (!product) throw new ApiError(404, "Product not found");

  const curatedBundleIds = (product.frequentlyBoughtTogether || []).map(String);
  const [related, unorderedCuratedBundle, reviews, questions] = await Promise.all([
    Product.find({
      _id: { $ne: product._id },
      category: product.category?._id,
      isVisible: true
    })
      .limit(8)
      .select("name slug images price compareAtPrice discountBadge stockQuantity stockStatus lowStockThreshold variants ratingAverage category"),
    curatedBundleIds.length
      ? Product.find({ _id: { $in: curatedBundleIds, $ne: product._id }, isVisible: true })
        .select("name slug images price compareAtPrice discountBadge stockQuantity stockStatus lowStockThreshold variants ratingAverage category isPrescriptionRequired")
      : [],
    Review.find({ product: product._id, status: "Approved" })
      .populate("customer", "name avatar")
      .sort("-createdAt")
      .lean(),
    ProductQuestion.find({ product: product._id, status: "Answered" })
      .select("question answer answeredAt customerName helpfulVoters createdAt")
      .sort("-answeredAt -createdAt")
      .limit(20)
      .lean()
  ]);
  const curatedBundleById = new Map(unorderedCuratedBundle.map((item) => [String(item._id), item]));
  const curatedBundle = curatedBundleIds.map((id) => curatedBundleById.get(id)).filter(Boolean);

  const reviewerIds = reviews.map((review) => review.customer?._id).filter(Boolean);
  const verifiedOrders = reviewerIds.length
    ? await (await import("../models/Order.js")).Order.find({
        customer: { $in: reviewerIds },
        status: { $in: ["Completed", "Ready for Pickup", "Out for Delivery", "Confirmed"] },
        "payment.status": { $in: ["Paid", "Payment Submitted"] },
        "items.product": product._id
      }).select("customer").lean()
    : [];
  const verifiedCustomerIds = new Set(verifiedOrders.map((order) => String(order.customer)));
  const reviewsWithVerification = reviews.map((review) => ({
    ...review,
    photos: (review.photos || [])
      .filter((photo) => photo.status === "Approved")
      .map(({ url, publicId, originalName }) => ({ url, publicId, access: "private", originalName })),
    verifiedPurchase: verifiedCustomerIds.has(String(review.customer?._id))
  }));

  const isAdmin = req.user && req.user.role !== "Customer";
  const branchAdjustedProducts = await applyBranchAvailability([product, ...related, ...curatedBundle], req.query.branch);
  const branchAdjustedProduct = branchAdjustedProducts[0];
  const branchAdjustedRelated = branchAdjustedProducts.slice(1, related.length + 1);
  const branchAdjustedCuratedBundle = branchAdjustedProducts.slice(related.length + 1);
  const cleanedProduct = filterSensitiveFields(branchAdjustedProduct, isAdmin);

  res.json({
    success: true,
    data: {
      product: cleanedProduct,
      related: branchAdjustedRelated.map((item) => filterSensitiveFields(item, isAdmin)),
      frequentlyBoughtTogether: branchAdjustedCuratedBundle.map((item) => filterSensitiveFields(item, isAdmin)),
      questions: questions.map((question) => ({
        ...question,
        helpfulVotes: question.helpfulVoters?.length || 0,
        helpfulVoters: undefined
      })),
      reviews: reviewsWithVerification
    }
  });
});

export const searchSuggestions = asyncHandler(async (req, res) => {
  const query = String(req.query.q || "").trim().slice(0, 160);
  if (!query) return res.json({ success: true, data: { products: [], categories: [], didYouMean: null } });

  const [products, categories] = await Promise.all([
    Product.find({ isVisible: true, ...buildTextSearch(query, ["name", "brand", "tags", "keywords"], true) })
      .limit(8)
      .select("name slug images price stockStatus category isPrescriptionRequired")
      .populate("category", "name slug"),
    Category.find({ status: "Active", ...buildTextSearch(query, ["name", "description", "section"], true) })
      .limit(5)
      .select("name slug image")
  ]);

  // Only compute didYouMean when no product results found — saves a DB query
  let suggestion = null;
  if (products.length === 0) {
    const candidateProducts = await Product.find({ isVisible: true }).limit(100).select("name").lean();
    suggestion = didYouMean(query, candidateProducts.map((item) => item.name));
  }

  res.json({
    success: true,
    data: {
      products,
      categories,
      didYouMean: suggestion
    }
  });
});

export const requestAvailability = asyncHandler(async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(String(req.params.id || ""))) throw new ApiError(400, "Product ID is invalid");
  const product = await Product.findOne({ _id: req.params.id, isVisible: true });
  if (!product) throw new ApiError(404, "Product not found");

  const request = await AvailabilityRequest.create({
    product: product._id,
    customer: req.user?._id,
    name: req.body.name || req.user?.name,
    email: req.body.email || req.user?.email,
    phone: req.body.phone || req.user?.phone
  });

  res.status(201).json({ success: true, data: request });
});

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function applyBranchAvailability(products, branchId) {
  if (!branchId) return products;
  if (!/^[a-f0-9]{24}$/i.test(String(branchId))) throw new ApiError(400, "Branch filter is invalid");
  if (!(await Branch.exists({ _id: branchId, status: "Active" }))) {
    throw new ApiError(400, "Selected branch is not available");
  }

  const productObjects = products.map((product) => (
    product.toObject ? product.toObject({ virtuals: true }) : { ...product }
  ));
  const productIds = productObjects.map((product) => product._id).filter(Boolean);
  if (!productIds.length) return productObjects;

  const rows = await BranchInventory.find({ product: { $in: productIds } }).lean();
  const configuredKeys = new Set(rows.map((row) => branchInventoryKey(row.product, row.variantId)));
  const selectedRows = new Map(
    rows
      .filter((row) => String(row.branch) === String(branchId))
      .map((row) => [branchInventoryKey(row.product, row.variantId), row])
  );

  return productObjects.map((product) => {
    if (product.variants?.length) {
      const variants = product.variants.map((variant) => branchAdjustedStock(product, variant, configuredKeys, selectedRows));
      const stockQuantity = variants.reduce((sum, variant) => sum + variant.stockQuantity, 0);
      return { ...product, variants, stockQuantity, stockStatus: getStockStatus(stockQuantity, product.lowStockThreshold) };
    }
    const stock = branchAdjustedStock(product, null, configuredKeys, selectedRows);
    return { ...product, ...stock };
  });
}

function branchAdjustedStock(product, variant, configuredKeys, selectedRows) {
  const key = branchInventoryKey(product._id, variant?._id);
  const globalStock = variant ? variant.stockQuantity : product.stockQuantity;
  const selectedRow = selectedRows.get(key);
  if (!selectedRow && !configuredKeys.has(key)) return variant ? { ...variant } : {};

  const stockQuantity = selectedRow ? Math.min(globalStock, selectedRow.stockQuantity) : 0;
  const stockStatus = getStockStatus(stockQuantity, product.lowStockThreshold);
  return variant ? { ...variant, stockQuantity, stockStatus } : { stockQuantity, stockStatus };
}

function branchInventoryKey(productId, variantId) {
  return `${String(productId)}:${String(variantId || "")}`;
}

export const adjustStock = asyncHandler(async (req, res) => {
  const data = await withProductionTransaction(() => adjustStockData(req));
  invalidateProductCaches();
  res.json({ success: true, data });
});

async function adjustStockData(req) {
  const { stockQuantity, reason, changeAmount, variantId, orderId } = req.validated.body;
  await lockBranchAllocationProduct(req.params.id);
  const product = await Product.findById(req.params.id).populate("category supplier");
  if (!product) throw new ApiError(404, "Product not found");
  if (stockQuantity === undefined && changeAmount === undefined) {
    throw new ApiError(400, "Stock quantity or change amount is required");
  }

  const variant = product.variants?.length ? product.variants.id(variantId) : null;
  if (product.variants?.length && !variant) {
    throw new ApiError(400, "A valid product pack is required for this stock adjustment");
  }
  const previousStock = variant ? variant.stockQuantity : product.stockQuantity;
  const newStock = stockQuantity !== undefined
    ? nonNegativeNumber(stockQuantity, "Stock quantity")
    : previousStock + finiteNumber(changeAmount, "Stock change amount");
  if (!Number.isInteger(newStock) || newStock < 0) throw new ApiError(400, "Stock quantity must be a non-negative integer");

  if (variant) {
    variant.stockQuantity = newStock;
  } else {
    product.stockQuantity = newStock;
    product.stockStatus = getStockStatus(newStock, product.lowStockThreshold);
  }
  await product.validate();
  await assertProductAllocationsFit(product);
  await product.save();

  const movement = await StockMovement.create({
    product: product._id,
    variantId: variant?._id,
    previousStock,
    newStock,
    changeAmount: newStock - previousStock,
    reason: String(reason || "Manual adjustment").trim().slice(0, 500),
    admin: req.user?._id,
    linkedOrder: orderId
  });

  if (previousStock <= 0 && newStock > 0) {
    const pendingRequests = await AvailabilityRequest.find({ product: product._id, status: "Pending" })
      .populate("customer", "email")
      .limit(50);
    if (pendingRequests.length) {
      await AvailabilityRequest.updateMany(
        { _id: { $in: pendingRequests.map((r) => r._id) } },
        { $set: { status: "Notified", notifiedAt: new Date() } }
      );
      await Promise.all(
        pendingRequests.map((reqDoc) =>
          createNotification({
            recipient: reqDoc.customer?._id || reqDoc.customer,
            type: "product_restocked",
            title: `${product.name} is back in stock`,
            message: `${product.name} is now available to order in our pharmacy store.`,
            relatedModel: "Product",
            relatedId: product._id,
            link: `/product/${product.slug || product._id}`,
            email: reqDoc.customer?.email
          }).catch(() => {})
        )
      );
    }
  }

  return { product, movement };
}

export async function recordInitialProductStockMovements(product, req) {
  await validateFrequentlyBoughtTogether(product);
  const movements = stockMovementRows(product, null, req.user?._id, "Created catalog product with initial stock");
  if (movements.length) await StockMovement.insertMany(movements);
}

export async function validateProductEditorStockAllocations(product) {
  await lockBranchAllocationProduct(product._id);
  await product.validate();
  await validateFrequentlyBoughtTogether(product);
  await assertProductAllocationsFit(product);
}

export async function assertProductCanBeDeleted(product) {
  await lockBranchAllocationProduct(product._id);
  if (product.stockQuantity > 0) {
    throw new ApiError(400, "Set product stock to zero before deleting it");
  }
  if (await BranchInventory.exists({ product: product._id })) {
    throw new ApiError(400, "Remove this product's empty branch inventory allocations before deleting it");
  }
}

export async function recordProductStockMovements(product, req, previousProduct) {
  const reason = String(req.body?.stockAdjustmentReason || "Adjusted stock through product editor").trim().slice(0, 500);
  const movements = stockMovementRows(product, previousProduct, req.user?._id, reason);
  if (movements.length) await StockMovement.insertMany(movements);
}

async function assertProductAllocationsFit(product) {
  if (!product._id) return;
  const allocations = await BranchInventory.aggregate([
    { $match: { product: product._id } },
    { $group: { _id: "$variantId", total: { $sum: "$stockQuantity" } } }
  ]);
  for (const allocation of allocations) {
    const variantId = allocation._id;
    const availableStock = variantId
      ? product.variants?.id(variantId)?.stockQuantity
      : product.stockQuantity;
    if (availableStock === undefined || allocation.total > availableStock) {
      throw new ApiError(400, "Product stock cannot be lower than its allocated branch stock. Adjust branch allocations first.");
    }
  }
}

async function validateFrequentlyBoughtTogether(product) {
  const linkedProductIds = [...new Set((product.frequentlyBoughtTogether || []).map(String))];
  if (!linkedProductIds.length) return;
  if (await Product.countDocuments({ _id: { $in: linkedProductIds } }) !== linkedProductIds.length) {
    throw new ApiError(400, "One or more frequently bought together products do not exist");
  }
}

function stockMovementRows(product, previousProduct, admin, reason) {
  const currentVariants = product.variants || [];
  const previousVariants = previousProduct?.variants || [];
  if (!currentVariants.length && !previousVariants.length) {
    const previousStock = previousProduct?.stockQuantity || 0;
    if (product.stockQuantity === previousStock) return [];
    return [{
      product: product._id,
      previousStock,
      newStock: product.stockQuantity,
      changeAmount: product.stockQuantity - previousStock,
      reason,
      admin
    }];
  }

  const currentById = new Map(currentVariants.map((variant) => [String(variant._id), variant]));
  const previousById = new Map(previousVariants.map((variant) => [String(variant._id), variant]));
  const variantIds = new Set([...currentById.keys(), ...previousById.keys()]);
  return [...variantIds].flatMap((variantId) => {
    const current = currentById.get(variantId);
    const previous = previousById.get(variantId);
    const previousStock = previous?.stockQuantity || 0;
    const newStock = current?.stockQuantity || 0;
    if (newStock === previousStock) return [];
    return [{
      product: product._id,
      variantId,
      previousStock,
      newStock,
      changeAmount: newStock - previousStock,
      reason,
      admin
    }];
  });
}

export const importProductsCsv = asyncHandler(async (req, res) => {
  const csv = String(req.body?.csv || "").trim();
  if (!csv) throw new ApiError(400, "CSV content is required");
  const rows = parseCsv(csv);
  if (rows.length === 0) throw new ApiError(400, "CSV has no product rows");

  const imported = [];
  const skipped = [];
  for (const [index, row] of rows.entries()) {
    try {
      const name = row.name || row.product || row.title;
      const sku = row.sku || row.SKU;
      if (!name || !sku) throw new Error("name and sku are required");
      const category = row.category
        ? await Category.findOne({ name: new RegExp(`^${escapeRegex(row.category)}$`, "i") })
        : null;
      const supplier = row.supplier
        ? await Supplier.findOne({ name: new RegExp(`^${escapeRegex(row.supplier)}$`, "i") })
        : null;
      const stockQuantity = nonNegativeInteger(row.stockQuantity || row.stock || 0, "stock quantity");
      const price = positiveNumber(row.price || 0, "price");
      const lowStockThreshold = nonNegativeInteger(row.lowStockThreshold || 5, "low stock threshold");
      const compareAtPrice = row.compareAtPrice || row.compareAt
        ? nonNegativeNumber(row.compareAtPrice || row.compareAt, "compare-at price")
        : undefined;

      const update = {
        name,
        slug: row.slug || slugify(name),
        sku,
        barcode: row.barcode || undefined,
        brand: row.brand || "Premium Care",
        category: category?._id,
        supplier: supplier?._id,
        price,
        compareAtPrice,
        stockQuantity,
        stockStatus: getStockStatus(stockQuantity, lowStockThreshold),
        lowStockThreshold,
        tags: splitList(row.tags),
        keywords: splitList(row.keywords),
        description: row.description || `${name} imported from CSV.`,
        isVisible: row.isVisible === undefined ? true : ["true", "1", "yes"].includes(String(row.isVisible).toLowerCase())
      };
      let product = await Product.findOne({ sku });
      const previousProduct = product?.toObject() || null;
      if (product) product.set(update);
      else product = new Product(update);
      await product.validate();
      await assertProductAllocationsFit(product);
      await product.save();
      const movements = stockMovementRows(product, previousProduct, req.user?._id, "Imported catalog stock from CSV");
      if (movements.length) await StockMovement.insertMany(movements);
      imported.push(product._id);
    } catch (err) {
      skipped.push({ row: index + 2, reason: err.message });
    }
  }

  invalidateProductCaches();
  res.status(201).json({ success: true, data: { importedCount: imported.length, skipped } });
});

export const bulkPriceUpdate = asyncHandler(async (req, res) => {
  const { mode = "percentage", value = 0, category, brand } = req.body || {};
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new ApiError(400, "Valid value is required");
  if (!["percentage", "fixed"].includes(mode)) throw new ApiError(400, "Price update mode must be percentage or fixed");
  if (mode === "fixed" && amount < 0) throw new ApiError(400, "Fixed price cannot be negative");
  if (mode === "percentage" && (amount < -100 || amount > 1000)) {
    throw new ApiError(400, "Percentage price change must be between -100 and 1000");
  }
  const filters = {};
  if (category) {
    if (!/^[a-f0-9]{24}$/i.test(String(category))) throw new ApiError(400, "Category filter is invalid");
    filters.category = category;
  }
  if (brand) filters.brand = new RegExp(`^${escapeRegex(String(brand).slice(0, 160))}$`, "i");

  const products = await Product.find(filters).select("price compareAtPrice variants");
  for (const product of products) {
    const nextPrice = mode === "fixed"
      ? amount
      : Math.max(0, Math.round(product.price + (product.price * amount / 100)));
    product.compareAtPrice = nextPrice < (product.compareAtPrice || product.price)
      ? (product.compareAtPrice || product.price)
      : undefined;
    product.price = nextPrice;
    // eslint-disable-next-line no-await-in-loop
    await product.save();
  }
  await invalidateProductCaches();
  res.json({ success: true, data: { updatedCount: products.length } });
});

function invalidateProductCaches() {
  return Promise.all([
    cache.invalidatePattern("/products"),
    cache.invalidatePattern("/home"),
    cache.invalidatePattern("/dashboard"),
    cache.invalidatePattern("/analytics"),
    cache.invalidatePattern("/search")
  ]);
}

function finiteNumber(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new ApiError(400, `${label} must be a valid number`);
  return number;
}

function nonNegativeNumber(value, label) {
  const number = finiteNumber(value, label);
  if (number < 0) throw new ApiError(400, `${label} cannot be negative`);
  return number;
}

function positiveNumber(value, label) {
  const number = finiteNumber(value, label);
  if (number <= 0) throw new ApiError(400, `${label} must be greater than zero`);
  return number;
}

function nonNegativeInteger(value, label) {
  const number = nonNegativeNumber(value, label);
  if (!Number.isInteger(number)) throw new ApiError(400, `${label} must be a non-negative integer`);
  return number;
}

export const getLowStockAlerts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);

  const [docs, total] = await Promise.all([
    Product.find({ $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] } })
      .populate("category", "name slug")
      .sort({ stockQuantity: 1 })
      .skip(skip)
      .limit(limit),
    Product.countDocuments({ $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] } })
  ]);

  res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
});

function splitList(value) {
  if (!value) return [];
  return String(value).split(/[|,]/).map((item) => item.trim().toLowerCase()).filter(Boolean);
}

function slugify(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function parseCsv(csv) {
  const lines = csv.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((header) => header.trim());
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    return headers.reduce((row, header, index) => {
      row[header] = values[index]?.trim() || "";
      return row;
    }, {});
  });
}

function splitCsvLine(line) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && line[i + 1] === '"') {
      current += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current);
  return values;
}

export const getExpiryAlerts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const daysThreshold = req.query.days === undefined ? 90 : nonNegativeInteger(req.query.days, "Expiry threshold days");
  if (daysThreshold > 3650) throw new ApiError(400, "Expiry threshold days cannot exceed 3650");
  const thresholdDate = new Date();
  thresholdDate.setDate(thresholdDate.getDate() + daysThreshold);

  const filters = {
    expiryDate: { $lte: thresholdDate, $gte: new Date() }
  };

  const [docs, total] = await Promise.all([
    Product.find(filters).populate("category", "name slug").sort({ expiryDate: 1 }).skip(skip).limit(limit),
    Product.countDocuments(filters)
  ]);

  res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
});

export const getInventorySummary = asyncHandler(async (req, res) => {
  const [totalProducts, lowStock, outOfStock, expired, expiringSoon, totalValue] = await Promise.all([
    Product.countDocuments(),
    Product.countDocuments({ $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] } }),
    Product.countDocuments({ stockQuantity: 0 }),
    Product.countDocuments({ expiryDate: { $lt: new Date() } }),
    Product.countDocuments({ expiryDate: { $lte: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), $gte: new Date() } }),
    Product.aggregate([{ $group: { _id: null, total: { $sum: { $multiply: ["$price", "$stockQuantity"] } } } }])
  ]);

  res.json({
    success: true,
    data: {
      totalProducts,
      lowStock,
      outOfStock,
      expired,
      expiringSoon,
      inventoryValue: totalValue[0]?.total || 0
    }
  });
});

export const lookupInventoryProduct = asyncHandler(async (req, res) => {
  const code = String(req.params.code || "").trim().slice(0, 200);
  if (!code) throw new ApiError(400, "Barcode, QR value, SKU, or product slug is required");
  const exact = new RegExp(`^${escapeRegex(code)}$`, "i");
  const product = await Product.findOne({
    $or: [{ barcode: exact }, { sku: exact }, { slug: exact }, { "variants.barcode": exact }, { "variants.sku": exact }]
  }).populate("category supplier", "name phone email");
  if (!product) throw new ApiError(404, "No inventory product matched this code");
  const matchedVariant = product.variants?.find((variant) => exact.test(variant.barcode || "") || exact.test(variant.sku || ""));
  res.json({ success: true, data: { ...product.toObject(), matchedVariant } });
});

export const getStockMovementLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = {};

  if (req.query.product) filters.product = await matchingIds(Product, req.query.product, ["name", "sku", "barcode"]);
  if (req.query.admin) filters.admin = await matchingIds(User, req.query.admin, ["name", "email"]);
  if (req.query.from || req.query.to) {
    filters.createdAt = dateRange(req.query);
  }

  const [docs, total] = await Promise.all([
    StockMovement.find(filters)
      .populate("product", "name sku")
      .populate("branch", "code name")
      .populate("admin", "name email")
      .populate("linkedOrder", "orderNumber")
      .sort("-createdAt")
      .skip(skip)
      .limit(limit),
    StockMovement.countDocuments(filters)
  ]);

  res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
});

function dateRange(query) {
  const range = {};
  if (query.from) range.$gte = validDate(query.from, "from");
  if (query.to) range.$lte = validDate(query.to, "to");
  if (range.$gte && range.$lte && range.$gte > range.$lte) {
    throw new ApiError(400, "from date must be before to date");
  }
  return range;
}

function validDate(value, label) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, `Invalid ${label} date`);
  return date;
}

async function matchingIds(Model, value, fields) {
  const query = String(value || "").trim().slice(0, 160);
  if (/^[a-f\d]{24}$/i.test(query)) return query;
  const expression = new RegExp(escapeRegex(query), "i");
  const docs = await Model.find({ $or: fields.map((field) => ({ [field]: expression })) }).limit(100).select("_id").lean();
  return { $in: docs.map((doc) => doc._id) };
}
