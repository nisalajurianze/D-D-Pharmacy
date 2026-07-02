import mongoose from "mongoose";

const productQuestionSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    customerName: { type: String, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    question: { type: String, required: true, trim: true, maxlength: 3000 },
    answer: { type: String, trim: true, maxlength: 5000 },
    status: { type: String, enum: ["Open", "Answered", "Hidden", "Deleted"], default: "Open" },
    answeredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    answeredAt: Date,
    helpfulVoters: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      validate: { validator: maxItems(5000), message: "Too many helpful votes" }
    },
    safetyNoteAcknowledged: { type: Boolean, default: true }
  },
  { timestamps: true }
);

productQuestionSchema.index({ product: 1, createdAt: -1 });
productQuestionSchema.index({ status: 1 });
productQuestionSchema.index({ question: "text", answer: "text", customerName: "text" });

export const ProductQuestion = mongoose.model("ProductQuestion", productQuestionSchema);

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
