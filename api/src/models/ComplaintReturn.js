import mongoose from "mongoose";
import { complaintStatuses } from "../constants/enums.js";

const complaintReturnSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["Complaint", "Return Request", "Order Issue", "Damaged/Wrong Item"], required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    reason: { type: String, required: true, trim: true, maxlength: 240 },
    message: { type: String, trim: true, maxlength: 3000 },
    attachment: {
      url: safeMediaField(),
      publicId: { type: String, trim: true, maxlength: 300 },
      fileType: { type: String, trim: true, maxlength: 120 }
    },
    status: { type: String, enum: complaintStatuses, default: "Submitted" },
    adminReply: { type: String, trim: true, maxlength: 3000 },
    repliedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    repliedAt: Date,
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    internalNotes: {
      type: [
      {
        note: { type: String, trim: true, maxlength: 2000 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        createdAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "Complaint cannot contain more than 200 internal notes" }
    }
  },
  { timestamps: true }
);

complaintReturnSchema.index({ customer: 1, createdAt: -1 });
complaintReturnSchema.index({ status: 1, type: 1 });
complaintReturnSchema.index({ reason: "text", message: "text" });

export const ComplaintReturn = mongoose.model("ComplaintReturn", complaintReturnSchema);

function safeMediaField() {
  return {
    type: String,
    trim: true,
    maxlength: 2000,
    validate: { validator: (value) => !value || value.startsWith("/") || value.startsWith("https://"), message: "Attachment URL must use an internal path or https://" }
  };
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
