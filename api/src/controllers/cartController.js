import { z } from "zod";
import { Cart } from "../models/Cart.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i, "Invalid identifier");

export const syncCartSchema = z.object({
  body: z.object({
    items: z.array(
      z.object({
        _id: objectIdSchema.optional(),
        product: objectIdSchema.optional(),
        variantId: objectIdSchema.optional(),
        selectedVariant: z.object({ _id: objectIdSchema.optional() }).passthrough().optional(),
        quantity: z.coerce.number().int().min(1).max(100)
      }).passthrough().refine((item) => Boolean(item._id || item.product), "Product identifier required")
    ).max(60),
    couponCode: z.string().trim().max(80).nullable().optional()
  })
});

export const addToCartSchema = z.object({
  body: z.object({
    productId: objectIdSchema,
    variantId: objectIdSchema.optional(),
    quantity: z.coerce.number().int().min(1).max(100).optional().default(1)
  }).strict()
});

const CART_PRODUCT_SELECT =
  "name slug price compareAtPrice images stockQuantity stockStatus lowStockThreshold isPrescriptionRequired medicineClassification variants isVisible category";

async function hydrateCart(cart) {
  const hydratedItems = (cart?.items || [])
    .filter((item) => item.product && item.product.isVisible !== false)
    .map((item) => {
      const product = item.product;
      const variant = item.variantId
        ? product.variants?.find((v) => v._id.toString() === item.variantId.toString())
        : null;

      const availableStock = variant ? variant.stockQuantity : product.stockQuantity;
      const price = variant ? variant.price : product.price;
      const compareAtPrice = variant ? variant.compareAtPrice : product.compareAtPrice;
      const stockStatus = variant ? variant.stockStatus : product.stockStatus;

      return {
        _id: product._id,
        name: product.name,
        slug: product.slug,
        price,
        compareAtPrice,
        stockQuantity: availableStock,
        stockStatus,
        isPrescriptionRequired: product.isPrescriptionRequired,
        medicineClassification: product.medicineClassification,
        category: product.category,
        images: product.images,
        selectedVariant: variant
          ? {
              _id: variant._id,
              label: variant.label,
              sku: variant.sku,
              price: variant.price,
              compareAtPrice: variant.compareAtPrice,
              stockQuantity: variant.stockQuantity,
              stockStatus: variant.stockStatus
            }
          : undefined,
        quantity: Math.min(item.quantity, Math.max(availableStock, 0))
      };
    })
    .filter((item) => item.quantity > 0);

  return {
    items: hydratedItems,
    couponCode: cart?.couponCode || null
  };
}

// @route   GET /api/customer/cart
// @desc    Get user's cart and hydrate product details
export const getCart = asyncHandler(async (req, res) => {
  let cart = await Cart.findOne({ customer: req.user._id }).populate({
    path: "items.product",
    select: CART_PRODUCT_SELECT
  });

  if (!cart) {
    cart = await Cart.create({ customer: req.user._id, items: [] });
  }

  res.json({
    success: true,
    data: await hydrateCart(cart)
  });
});

// @route   PUT /api/customer/cart
// @desc    Sync the full cart from client (overwrites existing items)
export const syncCart = asyncHandler(async (req, res) => {
  const { items, couponCode } = req.validated.body;

  const cleanItems = items.map((item) => ({
    product: item._id || item.product,
    variantId: item.selectedVariant?._id || item.variantId || undefined,
    quantity: Math.min(100, Math.max(1, Number(item.quantity) || 1))
  }));

  const cart = await Cart.findOneAndUpdate(
    { customer: req.user._id },
    { items: cleanItems, couponCode: couponCode || null },
    { new: true, upsert: true }
  ).populate({
    path: "items.product",
    select: CART_PRODUCT_SELECT
  });

  res.json({ success: true, data: await hydrateCart(cart) });
});

// @route   POST /api/customer/cart/add
// @desc    Add an item to the cart
export const addToCart = asyncHandler(async (req, res) => {
  const { productId, variantId, quantity } = req.validated.body;
  const qty = Math.min(100, Math.max(1, Number(quantity) || 1));

  const product = await Product.findOne({ _id: productId, isVisible: true }).select("stockQuantity variants");
  if (!product) throw new ApiError(404, "Product not found");
  const variant = variantId ? product.variants?.id(variantId) : null;
  if (variantId && !variant) throw new ApiError(400, "Selected pack was not found");
  if (product.variants?.length && !variant) throw new ApiError(400, "Select a pack variant first");
  const availableStock = variant ? variant.stockQuantity : product.stockQuantity;
  if (availableStock <= 0) throw new ApiError(400, "This item is currently out of stock");

  let cart = await Cart.findOne({ customer: req.user._id });
  if (!cart) {
    cart = new Cart({ customer: req.user._id, items: [] });
  }

  const existingItem = cart.items.find(
    (item) =>
      item.product.toString() === productId &&
      (item.variantId?.toString() || "") === (variantId || "")
  );

  if (existingItem) {
    existingItem.quantity = Math.min(existingItem.quantity + qty, availableStock, 100);
  } else {
    cart.items.push({ product: productId, variantId, quantity: Math.min(qty, availableStock, 100) });
  }

  await cart.save();
  await cart.populate({ path: "items.product", select: CART_PRODUCT_SELECT });
  res.json({ success: true, data: await hydrateCart(cart) });
});

// @route   DELETE /api/customer/cart
// @desc    Clear the user's cart
export const clearCart = asyncHandler(async (req, res) => {
  await Cart.findOneAndUpdate(
    { customer: req.user._id },
    { items: [], couponCode: null },
    { upsert: true }
  );

  res.json({ success: true, message: "Cart cleared", data: { items: [], couponCode: null } });
});
