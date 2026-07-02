import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    senderRole: { type: String, enum: ["Super Admin", "Admin", "Pharmacist / Staff", "Customer", "System"], default: "Customer" },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    attachments: {
      type: [
      {
        url: { type: String, trim: true, maxlength: 2000, validate: { validator: isSafeMediaLink, message: "Chat attachment URL must use https://" } },
        publicId: { type: String, trim: true, maxlength: 300 },
        fileType: { type: String, trim: true, maxlength: 120 }
      }
      ],
      validate: { validator: maxItems(5), message: "Chat messages cannot contain more than 5 attachments" }
    },
    seenAt: Date
  },
  { timestamps: true }
);

const chatConversationSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    subject: { type: String, trim: true, maxlength: 160 },
    contextType: {
      type: String,
      enum: ["General", "Order", "Prescription", "Product Question", "Complaint"],
      default: "General"
    },
    contextId: mongoose.Schema.Types.ObjectId,
    status: { type: String, enum: ["Sent", "Seen", "Replied", "Resolved", "Closed", "Reopened"], default: "Sent" },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    messages: { type: [chatMessageSchema], validate: { validator: maxItems(1000), message: "Chat conversations cannot contain more than 1000 messages" } },
    autoReplySent: { type: Boolean, default: false },
    customerRating: {
      score: { type: Number, min: 1, max: 5 },
      comment: { type: String, trim: true, maxlength: 500 },
      ratedAt: Date
    },
    internalNotes: {
      type: [
      {
        note: { type: String, trim: true, maxlength: 2000 },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        createdAt: { type: Date, default: Date.now }
      }
      ],
      validate: { validator: maxItems(200), message: "Chat conversations cannot contain more than 200 internal notes" }
    }
  },
  { timestamps: true }
);

chatConversationSchema.index({ customer: 1, updatedAt: -1 });
chatConversationSchema.index({ status: 1, assignedTo: 1 });
chatConversationSchema.index({ subject: "text", "messages.body": "text" });

export const ChatConversation = mongoose.model("ChatConversation", chatConversationSchema);

function isSafeMediaLink(value) {
  return !value || value.startsWith("https://");
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
