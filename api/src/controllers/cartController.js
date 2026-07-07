import { Cart } from "../models/Cart.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

// @route   GET /api/cart
// @desc    Get user's cart and hydrate product details
export const getCart = asyncHandler(async (req, res) => {
  let cart = await Cart.findOne({ customer: req.user._id })
    .populate({
      path: "items.product",
      select: "name slug price compareAtPrice images stockQuantity lowStockThreshold isPrescriptionRequired category"
    });

  if (!cart) {
    cart = await Cart.create({ customer: req.user._id, items: [] });
  }

  // Filter out products that no longer exist and hydrate items
  const hydratedItems = cart.items
    .filter(item => item.product != null)
    .map(item => {
      const product = item.product;
      const variant = item.variantId ? product.variants?.find(v => v._id.toString() === item.variantId.toString()) : null;
      
      const availableStock = variant ? variant.stockQuantity : product.stockQuantity;
      const price = variant ? variant.price : product.price;
      const compareAtPrice = variant ? variant.compareAtPrice : product.compareAtPrice;

      return {
        _id: product._id,
        name: product.name,
        slug: product.slug,
        price,
        compareAtPrice,
        stockQuantity: availableStock,
        isPrescriptionRequired: product.isPrescriptionRequired,
        category: product.category,
        images: product.images,
        selectedVariant: variant ? {
          _id: variant._id,
          label: variant.label,
          sku: variant.sku,
          price: variant.price,
          compareAtPrice: variant.compareAtPrice,
          stockQuantity: variant.stockQuantity
        } : undefined,
        quantity: Math.min(item.quantity, availableStock)
      };
    })
    .filter(item => item.quantity > 0);

  // Note: if items were dropped or clamped, we could optionally save the cart here.
  // For now we just return the hydrated valid items.

  res.json({
    success: true,
    data: {
      items: hydratedItems,
      couponCode: cart.couponCode
    }
  });
});

// @route   PUT /api/cart
// @desc    Sync the full cart from client (overwrites existing items)
export const syncCart = asyncHandler(async (req, res) => {
  const { items, couponCode } = req.body;

  if (!Array.isArray(items)) {
    throw new ApiError(400, "Items must be an array");
  }

  const cleanItems = items.map(item => ({
    product: item._id || item.product,
    variantId: item.selectedVariant?._id || item.variantId,
    quantity: Math.max(1, Number(item.quantity) || 1)
  }));

  const cart = await Cart.findOneAndUpdate(
    { customer: req.user._id },
    { items: cleanItems, couponCode: couponCode || null },
    { new: true, upsert: true }
  ).populate({
    path: "items.product",
    select: "name slug price compareAtPrice images stockQuantity lowStockThreshold isPrescriptionRequired category"
  });

  res.json({ success: true, data: cart });
});

// @route   POST /api/cart/add
// @desc    Add an item to the cart
export const addToCart = asyncHandler(async (req, res) => {
  const { productId, variantId, quantity } = req.body;
  const qty = Math.max(1, Number(quantity) || 1);

  let cart = await Cart.findOne({ customer: req.user._id });
  if (!cart) {
    cart = new Cart({ customer: req.user._id, items: [] });
  }

  const existingItem = cart.items.find(item => 
    item.product.toString() === productId && 
    (item.variantId?.toString() || "") === (variantId || "")
  );

  if (existingItem) {
    existingItem.quantity += qty;
  } else {
    cart.items.push({ product: productId, variantId, quantity: qty });
  }

  await cart.save();
  res.json({ success: true, data: cart });
});

// @route   DELETE /api/cart
// @desc    Clear the user's cart
export const clearCart = asyncHandler(async (req, res) => {
  await Cart.findOneAndUpdate(
    { customer: req.user._id },
    { items: [], couponCode: null },
    { upsert: true }
  );

  res.json({ success: true, message: "Cart cleared" });
});
