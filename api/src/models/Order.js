import mongoose from "mongoose";
import { fulfillmentMethods, orderStatuses, paymentStatuses } from "../constants/enums.js";

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    variantId: mongoose.Schema.Types.ObjectId,
    branchInventory: { type: mongoose.Schema.Types.ObjectId, ref: "BranchInventory" },
    branchInventoryReserved: { type: Boolean, default: false },
    variantLabel: { type: String, trim: true, maxlength: 120 },
    variantSku: { type: String, trim: true, maxlength: 120 },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    image: { type: String, trim: true, maxlength: 2000, validate: { validator: isSafeMediaLink, message: "Order image URL must use an internal path or https://" } },
    quantity: { type: Number, required: true, min: 1, max: 1000 },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    requiresPrescription: { type: Boolean, default: false }
  },
  { _id: true }
);

const receiptSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, maxlength: 2000, validate: { validator: isSafeMediaLink, message: "Receipt URL must use an internal path or https://" } },
    publicId: { type: String, trim: true, maxlength: 300 },
    fileType: { type: String, trim: true, maxlength: 120 },
    status: {
      type: String,
      enum: ["Submitted", "Under Review", "Approved", "Rejected"],
      default: "Submitted"
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    notes: { type: String, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

const statusTimelineSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    note: { type: String, trim: true, maxlength: 500 },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    changedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const customerEditRequestSchema = new mongoose.Schema(
  {
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    requestedFields: { type: [{ type: String, trim: true, maxlength: 120 }], validate: { validator: maxItems(20), message: "Too many requested edit fields" } },
    status: { type: String, enum: ["Pending", "Reviewed", "Rejected"], default: "Pending" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    adminNote: { type: String, trim: true, maxlength: 1000 },
    requestedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const courierTimelineSchema = new mongoose.Schema(
  {
    status: { type: String, required: true, trim: true, maxlength: 120 },
    note: { type: String, trim: true, maxlength: 500 },
    occurredAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    customerSnapshot: {
      name: { type: String, trim: true, maxlength: 120 },
      email: { type: String, trim: true, lowercase: true, maxlength: 254 },
      phone: { type: String, trim: true, maxlength: 32 }
    },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
    fulfillmentMethod: { type: String, enum: fulfillmentMethods, required: true },
    delivery: {
      address: { type: String, trim: true, maxlength: 500 },
      notes: { type: String, trim: true, maxlength: 1000 },
      deliveryFee: { type: Number, default: 0, min: 0 },
      city: { type: String, trim: true, maxlength: 120 },
      area: { type: String, trim: true, maxlength: 120 },
      preferredSlot: { type: String, trim: true, maxlength: 120 },
      etaText: { type: String, trim: true, maxlength: 120 }
    },
    pickup: {
      personName: { type: String, trim: true, maxlength: 120 },
      phone: { type: String, trim: true, maxlength: 32 },
      preferredAt: Date,
      instructions: { type: String, trim: true, maxlength: 1000 }
    },
    courier: {
      provider: { type: String, trim: true, maxlength: 80 },
      dispatchId: { type: String, trim: true, maxlength: 300 },
      trackingNumber: { type: String, trim: true, maxlength: 160 },
      trackingUrl: { type: String, trim: true, maxlength: 1000, validate: { validator: isSafeMediaLink, message: "Courier tracking URL must use an internal path or https://" } },
      status: { type: String, trim: true, maxlength: 120 },
      dispatchedAt: Date,
      refreshedAt: Date,
      timeline: { type: [courierTimelineSchema], validate: { validator: maxItems(200), message: "Courier timeline cannot contain more than 200 entries" } }
    },
    items: { type: [orderItemSchema], validate: { validator: maxItems(100), message: "Orders cannot contain more than 100 items" } },
    coupon: {
      code: { type: String, trim: true, maxlength: 80 },
      discountType: { type: String, trim: true, maxlength: 40 },
      discountValue: Number
    },
    subtotal: { type: Number, required: true, min: 0 },
    discountTotal: { type: Number, default: 0, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: orderStatuses, default: "Pending" },
    payment: {
      method: {
        type: String,
        enum: ["Bank Transfer", "Payment Gateway", "Store Pickup", "Cash"],
        default: "Bank Transfer"
      },
      status: { type: String, enum: paymentStatuses, default: "Pending Payment" },
      gatewaySessionId: { type: String, trim: true, maxlength: 300 },
      reference: { type: String, trim: true, maxlength: 160 },
      receipt: receiptSchema,
      paidAt: Date,
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
    },
    prescriptionRequest: { type: mongoose.Schema.Types.ObjectId, ref: "PrescriptionRequest" },
    pharmacistOverrideLogged: { type: Boolean, default: false },
    createdByAdmin: { type: Boolean, default: false },
    inventoryDeducted: Boolean,
    inventoryDeductedAt: Date,
    inventoryRestockClaimedAt: Date,
    inventoryRestockedAt: Date,
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    adminNotes: {
      type: [
      {
        note: { type: String, trim: true, maxlength: 2000 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        createdAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "Orders cannot contain more than 200 admin notes" }
    },
    customerNotes: { type: String, trim: true, maxlength: 1000 },
    customerEditRequests: { type: [customerEditRequestSchema], validate: { validator: maxItems(50), message: "Orders cannot contain more than 50 edit requests" } },
    statusTimeline: { type: [statusTimelineSchema], validate: { validator: maxItems(200), message: "Orders cannot contain more than 200 timeline entries" } },
    verifiedInvoice: {
      available: { type: Boolean, default: false },
      verifiedAt: Date,
      qrPayload: { type: String, trim: true, maxlength: 2000 }
    },
    loyaltyPointsEarned: { type: Number, default: 0 },
    loyaltyPointsRedeemed: { type: Number, default: 0 },
    loyaltyPointsDiscount: { type: Number, default: 0 }
  },
  { timestamps: true }
);

orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ status: 1, "payment.status": 1, fulfillmentMethod: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ "customerSnapshot.name": "text", "customerSnapshot.phone": "text", orderNumber: "text" });

export const Order = mongoose.model("Order", orderSchema);

function isSafeMediaLink(value) {
  return !value || value.startsWith("/") || value.startsWith("https://");
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
