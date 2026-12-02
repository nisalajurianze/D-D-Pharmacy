import crypto from "node:crypto";
import { Product } from "../../models/Product.js";
import { Cart } from "../../models/Cart.js";
import { Order } from "../../models/Order.js";
import { Coupon } from "../../models/Coupon.js";
import { User } from "../../models/User.js";
import { BranchInventory } from "../../models/BranchInventory.js";
import { PrescriptionRequest } from "../../models/PrescriptionRequest.js";
import { BranchSetting, DeliverySetting, LoyaltySetting } from "../../models/Settings.js";
import { ApiError } from "../../utils/ApiError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { getStockStatus } from "../../utils/stock.js";
import { withProductionTransaction } from "../../utils/mongoTransaction.js";
import { createNotification } from "../../services/notificationService.js";
import { emitOrderCreated } from "../../services/realtimeService.js";
import { 
  branchInventoryKey, 
  resolveCheckoutBranch, 
  saveAndReserveInventory 
} from "./orderInventory.js";

export const reorderItems = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, "Order not found");
  if (req.user.role === "Customer" && String(order.customer) !== String(req.user._id)) {
    throw new ApiError(403, "You cannot reorder this order");
  }

  const productIds = order.items.map((item) => item.product).filter(Boolean);
  const products = await Product.find({ _id: { $in: productIds }, isVisible: true, stockQuantity: { $gt: 0 } })
    .populate("category", "name slug");
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  const selectedBranch = await resolveCheckoutBranch(req.user.selectedBranch);
  const branchInventoryRows = selectedBranch
    ? await BranchInventory.find({ product: { $in: productIds } }).lean()
    : [];
  const configuredBranchInventoryKeys = new Set(
    branchInventoryRows.map((row) => branchInventoryKey(row.product, row.variantId))
  );
  const selectedBranchInventory = new Map(
    branchInventoryRows
      .filter((row) => String(row.branch) === String(selectedBranch))
      .map((row) => [branchInventoryKey(row.product, row.variantId), row])
  );
  const cartItems = [];

  let cart = await Cart.findOne({ customer: req.user._id });
  if (!cart) cart = new Cart({ customer: req.user._id, items: [] });

  for (const item of order.items) {
    const product = productMap.get(String(item.product));
    if (!product) continue;
    const variant = item.variantId ? product.variants?.id(item.variantId) : null;
    if (item.variantId && !variant) continue;
    const inventoryKey = branchInventoryKey(product._id, variant?._id);
    const branchInventory = selectedBranchInventory.get(inventoryKey);
    if (selectedBranch && configuredBranchInventoryKeys.has(inventoryKey) && !branchInventory) continue;
    const globalAvailableStock = variant ? variant.stockQuantity : product.stockQuantity;
    const availableStock = branchInventory
      ? Math.min(globalAvailableStock, branchInventory.stockQuantity)
      : globalAvailableStock;
    const quantity = Math.min(item.quantity, availableStock);
    if (!quantity) continue;
    const availableStockStatus = getStockStatus(availableStock, product.lowStockThreshold);
    const existing = cart.items.find((cartItem) => (
      String(cartItem.product) === String(product._id)
      && String(cartItem.variantId || "") === String(variant?._id || "")
    ));
    if (existing) existing.quantity = Math.min(existing.quantity + quantity, availableStock);
    else cart.items.push({ product: product._id, variantId: variant?._id, quantity });

    cartItems.push({
      _id: product._id,
      name: product.name,
      slug: product.slug,
      price: variant?.price ?? product.price,
      compareAtPrice: variant?.compareAtPrice ?? product.compareAtPrice,
      stockStatus: availableStockStatus,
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
        stockQuantity: availableStock,
        stockStatus: availableStockStatus
      } : undefined,
      quantity
    });
  }

  await cart.save();

  res.json({
    success: true,
    data: {
      items: cartItems,
      skipped: order.items.length - cartItems.length
    }
  });
});

export const createCheckoutOrder = asyncHandler(async (req, res) => {
  if (!req.user.emailVerifiedAt) {
    throw new ApiError(403, "Verify your email before checkout. You can resend the verification email from Profile settings.");
  }
  const order = await withProductionTransaction(async () => {
    const payload = req.validated.body;
    const createdOrder = await buildOrderFromPayload(payload, req.user);
    await saveAndReserveInventory(createdOrder);
    if (payload.prescriptionRequest) {
      const claimRx = await PrescriptionRequest.findOneAndUpdate(
        {
          _id: payload.prescriptionRequest,
          customer: req.user._id,
          linkedOrder: { $exists: false },
          status: { $nin: ["Completed", "Rejected/Closed"] }
        },
        { linkedOrder: createdOrder._id, status: "Order Created" },
        { new: true }
      );
      if (!claimRx) {
        throw new ApiError(400, "Selected prescription is invalid, expired, or already linked to another order");
      }
    }
    return createdOrder;
  });

  await createNotification({
    recipient: req.user._id,
    audience: "Customer",
    type: "order_created",
    title: "Order received",
    message: `Your order ${order.orderNumber} was received and is ${order.status.toLowerCase()}.`,
    relatedModel: "Order",
    relatedId: order._id,
    email: req.user.email,
    phone: req.user.phone
  });

  emitOrderCreated(order);

  res.status(201).json({ success: true, data: order });
});

export const createGuestCheckoutOrder = asyncHandler(async (req, res) => {
  const payload = req.validated.body;
  const { customerName, customerEmail, customerPhone } = payload;
  if (!customerName || !customerEmail || !customerPhone) {
    throw new ApiError(400, "Guest checkout requires name, email, and phone");
  }

  const order = await withProductionTransaction(async () => {
    const createdOrder = await buildOrderFromPayload(
      {
        ...payload,
        paymentMethod: payload.paymentMethod || "Bank Transfer",
        customerName,
        customerEmail,
        customerPhone
      },
      null
    );
    createdOrder.customerNotes = `${createdOrder.customerNotes || ""}`.trim();
    if (!createdOrder.statusTimeline?.length) {
      createdOrder.statusTimeline.push({ status: createdOrder.status, note: "Guest checkout order created" });
    }
    await saveAndReserveInventory(createdOrder);
    if (payload.prescriptionRequest) {
      const claimRx = await PrescriptionRequest.findOneAndUpdate(
        {
          _id: payload.prescriptionRequest,
          linkedOrder: { $exists: false },
          status: { $nin: ["Completed", "Rejected/Closed"] }
        },
        { linkedOrder: createdOrder._id, status: "Order Created" },
        { new: true }
      );
      if (!claimRx) {
        throw new ApiError(400, "Selected prescription is unavailable or already linked to an order");
      }
    }
    return createdOrder;
  });

  await createNotification({
    audience: "Admin",
    type: "guest_order_created",
    title: "Guest checkout order",
    message: `Guest order ${order.orderNumber} was created by ${customerName}.`,
    relatedModel: "Order",
    relatedId: order._id
  });

  emitOrderCreated(order);

  res.status(201).json({ success: true, data: order });
});

export const lookupGuestOrder = asyncHandler(async (req, res) => {
  const email = String(req.query.email || "").trim().toLowerCase().slice(0, 254);
  const orderNumber = String(req.query.orderNumber || "").trim().toUpperCase().slice(0, 80);
  if (!email || !orderNumber) throw new ApiError(400, "Email and order number are required");

  const order = await Order.findOne({
    orderNumber,
    "customerSnapshot.email": email
  }).select("orderNumber status fulfillmentMethod delivery pickup items subtotal discountTotal deliveryFee total payment.status payment.method verifiedInvoice.available createdAt updatedAt statusTimeline customerSnapshot");
  if (!order) throw new ApiError(404, "Order not found");

  res.json({ success: true, data: order });
});

export const createManualOrder = asyncHandler(async (req, res) => {
  if (!Array.isArray(req.body.items) || req.body.items.length === 0) {
    throw new ApiError(400, "Manual orders require at least one product item");
  }
  if (!req.body.fulfillmentMethod) {
    throw new ApiError(400, "Manual orders require a fulfillment method");
  }
  if (!req.body.customer && !req.body.customerName && !req.body.customerPhone) {
    throw new ApiError(400, "Manual orders require an existing customer or customer contact details");
  }

  const order = await withProductionTransaction(async () => {
    const body = req.validated.body;
    const customerId = body.customer && typeof body.customer === "object"
      ? (body.customer._id || body.customer.id)
      : body.customer;
    const customerDoc = customerId ? await User.findOne({ _id: customerId, role: "Customer" }) : null;
    if (customerId && !customerDoc) throw new ApiError(400, "Selected customer account was not found");
    const linkedPrescription = body.prescriptionRequest
      ? await PrescriptionRequest.findOne({
          _id: body.prescriptionRequest,
          linkedOrder: { $exists: false },
          status: { $nin: ["Completed", "Rejected/Closed"] }
        })
      : null;
    if (body.prescriptionRequest && !linkedPrescription) {
      throw new ApiError(400, "Prescription request is not available for order creation");
    }
    if (linkedPrescription?.prescriptionExpiresAt && new Date(linkedPrescription.prescriptionExpiresAt) < new Date(new Date().setHours(0, 0, 0, 0))) {
      throw new ApiError(400, "Expired prescription requests cannot be linked to a new manual order");
    }
    const createdOrder = await buildOrderFromPayload(
      {
        ...body,
        paymentMethod: body.paymentMethod || "Bank Transfer"
      },
      customerDoc,
      { allowCash: true }
    );
    createdOrder.createdByAdmin = true;
    createdOrder.status = body.status || "Under Review";
    createdOrder.statusTimeline = [{ status: createdOrder.status, note: "Manual order created", changedBy: req.user._id }];
    await saveAndReserveInventory(createdOrder, req.user._id);

    if (linkedPrescription) {
      const updatedRx = await PrescriptionRequest.findOneAndUpdate(
        { _id: linkedPrescription._id, linkedOrder: { $exists: false } },
        {
          linkedOrder: createdOrder._id,
          status: "Order Created",
          $push: { statusTimeline: { status: "Order Created", note: `Linked manual order ${createdOrder.orderNumber}`, changedBy: req.user._id } }
        },
        { new: true }
      );
      if (!updatedRx) {
        throw new ApiError(409, "Prescription request was already linked to another order");
      }
    }
    return createdOrder;
  });

  res.status(201).json({ success: true, data: order });
});

export const validateCoupon = asyncHandler(async (req, res) => {
  const code = String(req.params.code || "").trim().slice(0, 80);
  const subtotal = req.query.subtotal === undefined ? 0 : Number(req.query.subtotal);

  if (!code) throw new ApiError(400, "Coupon code is required");
  if (!Number.isFinite(subtotal) || subtotal < 0) throw new ApiError(400, "Invalid subtotal");

  const coupon = await Coupon.findOne({ code: code.toUpperCase(), active: true });
  if (!coupon) throw new ApiError(404, "Invalid coupon code");

  validateCouponRules(coupon, subtotal);

  const discount = coupon.discountType === "percentage"
    ? Math.min(subtotal * (coupon.discountValue / 100), subtotal)
    : Math.min(coupon.discountValue, subtotal);

  res.json({
    success: true,
    data: {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minimumOrderAmount: coupon.minimumOrderAmount,
      discount
    }
  });
});

async function buildOrderFromPayload(payload, user, { allowCash = false } = {}) {
  if (payload.fulfillmentMethod === "Delivery" && !payload.delivery?.address?.trim()) {
    throw new ApiError(400, "A delivery address is required for delivery orders");
  }
  const [branchSetting, deliverySetting] = await Promise.all([
    BranchSetting.findOne({ key: "default" }),
    DeliverySetting.findOne({ key: "default" })
  ]);
  if (payload.fulfillmentMethod === "Delivery" && branchSetting?.deliveryMethods?.deliveryEnabled === false) {
    throw new ApiError(400, "Delivery is currently unavailable");
  }
  if (payload.fulfillmentMethod === "Store Pickup" && (
    branchSetting?.deliveryMethods?.storePickupEnabled === false ||
    deliverySetting?.storePickupAvailable === false
  )) {
    throw new ApiError(400, "Store pickup is currently unavailable");
  }
  if (!allowCash) {
    if (payload.paymentMethod === "Cash") throw new ApiError(400, "Cash payment is only available for pharmacy-created orders");
    if (payload.paymentMethod === "Store Pickup" && payload.fulfillmentMethod !== "Store Pickup") {
      throw new ApiError(400, "Pay at pickup requires store pickup fulfillment");
    }
    if (payload.paymentMethod === "Bank Transfer" && branchSetting?.paymentMethods?.bankTransferEnabled === false) {
      throw new ApiError(400, "Bank transfer is currently unavailable");
    }
    if (payload.paymentMethod === "Payment Gateway" && branchSetting?.paymentMethods?.paymentGatewayEnabled === false) {
      throw new ApiError(400, "Payment gateway checkout is currently unavailable");
    }
    if (payload.paymentMethod === "Store Pickup" && branchSetting?.paymentMethods?.storePickupPaymentEnabled === false) {
      throw new ApiError(400, "Pay at pickup is currently unavailable");
    }
  }
  const selectedBranch = await resolveCheckoutBranch(payload.branch || user?.selectedBranch);
  const productIds = payload.items.map((item) => item.product);
  const products = await Product.find({ _id: { $in: productIds }, isVisible: true });
  const productMap = new Map(products.map((product) => [String(product._id), product]));
  const branchInventoryRows = selectedBranch
    ? await BranchInventory.find({ product: { $in: productIds } })
    : [];
  const configuredBranchInventoryKeys = new Set(
    branchInventoryRows.map((row) => branchInventoryKey(row.product, row.variantId))
  );
  const selectedBranchInventory = new Map(
    branchInventoryRows
      .filter((row) => String(row.branch) === String(selectedBranch))
      .map((row) => [branchInventoryKey(row.product, row.variantId), row])
  );

  const totalsByProduct = new Map();
  for (const item of payload.items) {
    totalsByProduct.set(item.product, (totalsByProduct.get(item.product) || 0) + Number(item.quantity || 0));
  }

  const items = payload.items.map((item) => {
    const product = productMap.get(item.product);
    if (!product) throw new ApiError(400, "One or more products are unavailable");
    const variant = item.variantId ? product.variants?.id(item.variantId) : null;
    if (item.variantId && !variant) throw new ApiError(400, `Selected pack is unavailable for "${product.name}"`);
    if (product.variants?.length && !variant) throw new ApiError(400, `Select a pack for "${product.name}"`);
    const inventoryKey = branchInventoryKey(product._id, variant?._id);
    const branchInventory = selectedBranchInventory.get(inventoryKey);
    if (selectedBranch && configuredBranchInventoryKeys.has(inventoryKey) && !branchInventory) {
      throw new ApiError(400, `"${product.name}" is not stocked at the selected branch`);
    }
    const globalAvailableStock = variant ? variant.stockQuantity : product.stockQuantity;
    const availableStock = branchInventory
      ? Math.min(globalAvailableStock, branchInventory.stockQuantity)
      : globalAvailableStock;
    // Enforce medicine regulation quantity caps aggregated across duplicate line items per order
    const totalProductQty = totalsByProduct.get(item.product) || item.quantity;
    if (product.maxFulfillmentQuantity && totalProductQty > product.maxFulfillmentQuantity) {
      throw new ApiError(400, `Quantity for "${product.name}" exceeds the maximum allowed limit of ${product.maxFulfillmentQuantity} units per order`);
    }
    // Enforce prescription uploads for Controlled schedule classification
    if (product.medicineClassification === "Controlled" && !payload.prescriptionRequest) {
      throw new ApiError(400, `"${product.name}" is a controlled substance. A valid pharmacist-reviewed prescription upload is required to complete this order.`);
    }
    // SEC-02: Validate sufficient stock before building order
    if (availableStock < item.quantity) {
      throw new ApiError(400, `Not enough stock for "${product.name}" (${availableStock} available, ${item.quantity} requested)`);
    }
    return {
      product: product._id,
      variantId: variant?._id,
      branchInventory: branchInventory?._id,
      branchInventoryReserved: Boolean(branchInventory),
      variantLabel: variant?.label,
      variantSku: variant?.sku,
      name: variant ? `${product.name} - ${variant.label}` : product.name,
      image: product.images?.[0]?.url,
      quantity: item.quantity,
      price: variant?.price ?? product.price,
      compareAtPrice: variant?.compareAtPrice ?? product.compareAtPrice,
      discount: Math.max((variant?.compareAtPrice || variant?.price || product.compareAtPrice || product.price) - (variant?.price ?? product.price), 0),
      requiresPrescription: product.isPrescriptionRequired
    };
  });

  const hasPrescriptionItems = items.some((item) => item.requiresPrescription);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // 1. Calculate Delivery Fee dynamically
  let deliveryFee = 0;
  if (payload.fulfillmentMethod === "Delivery") {
    if (deliverySetting) {
      if (subtotal >= (deliverySetting.freeDeliveryAbove || 0) && deliverySetting.freeDeliveryAbove > 0) {
        deliveryFee = 0;
      } else {
        const areaName = payload.delivery?.area;
        const matchedArea = deliverySetting.areas?.find(
          (a) => a.name === areaName && a.active !== false
        );
        if (matchedArea) {
          deliveryFee = matchedArea.fee;
        } else {
          deliveryFee = deliverySetting.fixedDeliveryFee || 0;
        }
      }
    }
  }

  // 2. Calculate Coupon Discount
  const normalizedCouponCode = String(payload.couponCode || "").trim().toUpperCase();
  const coupon = normalizedCouponCode ? await Coupon.findOne({ code: normalizedCouponCode, active: true }) : null;
  if (payload.couponCode && !coupon) throw new ApiError(400, "Invalid coupon code");
  if (coupon) validateCouponRules(coupon, subtotal);
  const couponSubtotal = coupon ? eligibleCouponSubtotal(coupon, items, productMap) : 0;
  if (coupon && couponSubtotal <= 0) throw new ApiError(400, "Coupon is not applicable to the selected products");
  const discountTotal = coupon ? calculateCouponDiscount(coupon, couponSubtotal) : 0;

  // 3. Calculate Loyalty Points Redemption
  let loyaltyPointsRedeemed = 0;
  let loyaltyPointsDiscount = 0;
  let userDoc = null;

  if (payload.loyaltyPointsRedeemed && payload.loyaltyPointsRedeemed > 0 && user) {
    const loyaltySetting = await LoyaltySetting.findOne({ key: "default" });
    if (loyaltySetting && loyaltySetting.enabled) {
      userDoc = await User.findById(user._id);
      if (userDoc) {
        const availablePoints = userDoc.loyaltyPoints || 0;
        const pointsToRedeem = Math.min(payload.loyaltyPointsRedeemed, availablePoints);

        if (pointsToRedeem >= (loyaltySetting.minimumRedeemPoints || 0)) {
          loyaltyPointsRedeemed = pointsToRedeem;
          loyaltyPointsDiscount = pointsToRedeem * (loyaltySetting.currencyPerPoint || 1);

          // Cap discount to total after coupon
          const remainingTotal = Math.max(subtotal + deliveryFee - discountTotal, 0);
          if (loyaltyPointsDiscount > remainingTotal) {
            loyaltyPointsRedeemed = Math.floor(remainingTotal / (loyaltySetting.currencyPerPoint || 1));
            loyaltyPointsDiscount = loyaltyPointsRedeemed * (loyaltySetting.currencyPerPoint || 1);
          }

          if (loyaltyPointsRedeemed < (loyaltySetting.minimumRedeemPoints || 0)) {
            loyaltyPointsRedeemed = 0;
            loyaltyPointsDiscount = 0;
          } else {
            const reserved = await User.findOneAndUpdate(
              { _id: user._id, loyaltyPoints: { $gte: loyaltyPointsRedeemed } },
              { $inc: { loyaltyPoints: -loyaltyPointsRedeemed } },
              { new: true }
            );
            if (!reserved) throw new ApiError(409, "Loyalty point balance changed. Refresh checkout and try again.");
          }
        }
      }
    }
  }

  if (coupon) {
    const couponFilter = { _id: coupon._id, active: true };
    if (coupon.usageLimit) couponFilter.usedCount = { $lt: coupon.usageLimit };
    const reservedCoupon = await Coupon.findOneAndUpdate(couponFilter, { $inc: { usedCount: 1 } }, { new: true });
    if (!reservedCoupon) {
      if (loyaltyPointsRedeemed > 0 && user?._id) {
        await User.findByIdAndUpdate(user._id, { $inc: { loyaltyPoints: loyaltyPointsRedeemed } });
      }
      throw new ApiError(409, "Coupon usage changed. Refresh checkout and try again.");
    }
  }

  const total = Math.max(subtotal + deliveryFee - discountTotal - loyaltyPointsDiscount, 0);

  const status = hasPrescriptionItems ? "Under Review" : "Pending";
  // Collision-safe order number: timestamp + 4 random hex chars
  const randomSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const order = new Order({
    orderNumber: `RX-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`,
    customer: user?._id,
    customerSnapshot: {
      name: user?.name || payload.customerName,
      email: user?.email || payload.customerEmail,
      phone: user?.phone || payload.customerPhone
    },
    branch: selectedBranch,
    fulfillmentMethod: payload.fulfillmentMethod,
    delivery: {
      ...payload.delivery,
      deliveryFee // Override client-supplied fee with validated calculation
    },
    pickup: payload.pickup,
    items,
    coupon: coupon
      ? { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue }
      : undefined,
    subtotal,
    discountTotal,
    deliveryFee,
    total,
    status,
    payment: {
      method: payload.paymentMethod,
      status: payload.paymentMethod === "Payment Gateway" ? "Processing" : "Pending Payment"
    },
    customerNotes: payload.customerNotes,
    prescriptionRequest: payload.prescriptionRequest,
    statusTimeline: [{ status, note: hasPrescriptionItems ? "Prescription item requires admin/pharmacist review" : "Order created" }],
    loyaltyPointsEarned: 0,
    loyaltyPointsRedeemed,
    loyaltyPointsDiscount
  });

  return order;
}

function calculateCouponDiscount(coupon, subtotal) {
  return coupon.discountType === "percentage"
    ? Math.min(subtotal * (coupon.discountValue / 100), subtotal)
    : Math.min(coupon.discountValue, subtotal);
}

function validateCouponRules(coupon, subtotal) {
  if (coupon.expiresAt && coupon.expiresAt < new Date()) throw new ApiError(400, "Coupon has expired");
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) throw new ApiError(400, "Coupon usage limit reached");
  if (subtotal < coupon.minimumOrderAmount) {
    throw new ApiError(400, `Minimum order amount of Rs. ${coupon.minimumOrderAmount} is required for this coupon`);
  }
}

function eligibleCouponSubtotal(coupon, items, productMap) {
  const productIds = new Set((coupon.applicableProducts || []).map(String));
  const categoryIds = new Set((coupon.applicableCategories || []).map(String));
  if (!productIds.size && !categoryIds.size) return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return items.reduce((sum, item) => {
    const product = productMap.get(String(item.product));
    const applies = productIds.has(String(item.product)) || categoryIds.has(String(product?.category || ""));
    return applies ? sum + item.price * item.quantity : sum;
  }, 0);
}
