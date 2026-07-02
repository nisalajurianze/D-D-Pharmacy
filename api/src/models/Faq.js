import mongoose from "mongoose";

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 500 },
    answer: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, trim: true, maxlength: 120 },
    status: { type: String, enum: ["Active", "Hidden"], default: "Active" },
    displayOrder: { type: Number, default: 0 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

faqSchema.index({ question: "text", answer: "text", category: "text" });
faqSchema.index({ status: 1, displayOrder: 1 });

export const Faq = mongoose.model("Faq", faqSchema);
