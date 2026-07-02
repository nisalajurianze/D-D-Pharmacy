import mongoose from "mongoose";

const cartSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        variantId: mongoose.Schema.Types.ObjectId,
        quantity: { type: Number, default: 1, min: 1 }
      }
    ],
    couponCode: String
  },
  { timestamps: true }
);

export const Cart = mongoose.model("Cart", cartSchema);
