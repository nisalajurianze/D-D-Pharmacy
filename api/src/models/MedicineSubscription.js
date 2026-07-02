import mongoose from "mongoose";

const subscriptionItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    variantId: mongoose.Schema.Types.ObjectId,
    productName: { type: String, required: true, trim: true, maxlength: 140 },
    quantity: { type: Number, default: 1, min: 1, max: 30 },
    notes: { type: String, trim: true, maxlength: 500 }
  },
  { _id: true }
);

const medicineSubscriptionSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
    items: {
      type: [subscriptionItemSchema],
      validate: [
        { validator: (value) => value.length > 0, message: "At least one medicine request is required" },
        { validator: maxItems(12), message: "Recurring medicine requests cannot contain more than 12 items" }
      ]
    },
    cadence: { type: String, enum: ["Every 30 days", "Every 60 days", "Every 90 days"], default: "Every 30 days" },
    fulfillmentMethod: { type: String, enum: ["Delivery", "Store Pickup"], default: "Delivery" },
    deliveryAddress: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: ["Requested", "Pending Pharmacist Review", "Active", "Paused", "Cancelled", "Rejected"],
      default: "Pending Pharmacist Review"
    },
    nextReviewAt: Date,
    pharmacistNotes: { type: String, trim: true, maxlength: 1500 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    linkedOrders: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Order" }],
      validate: { validator: maxItems(200), message: "Recurring medicine requests cannot link more than 200 orders" }
    },
    statusTimeline: {
      type: [
      {
        status: { type: String, trim: true, maxlength: 80 },
        note: { type: String, trim: true, maxlength: 500 },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        changedAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "Recurring medicine requests cannot contain more than 200 timeline entries" }
    }
  },
  { timestamps: true }
);

medicineSubscriptionSchema.index({ customer: 1, createdAt: -1 });
medicineSubscriptionSchema.index({ status: 1, nextReviewAt: 1 });
medicineSubscriptionSchema.index({ branch: 1, status: 1 });

export const MedicineSubscription = mongoose.model("MedicineSubscription", medicineSubscriptionSchema);

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
