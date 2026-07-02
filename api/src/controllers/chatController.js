import { ChatConversation } from "../models/ChatConversation.js";
import { buildAutoReply } from "../services/chatbotService.js";
import { createNotification } from "../services/notificationService.js";
import { Notification } from "../models/Notification.js";
import { Product } from "../models/Product.js";
import { Category } from "../models/Category.js";
import { BranchSetting, DeliverySetting } from "../models/Settings.js";
import { UploadAsset } from "../models/UploadAsset.js";
import { StaffShift } from "../models/StaffShift.js";
import { User } from "../models/User.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { buildTextSearch } from "../utils/search.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { sanitizePlainText } from "../utils/sanitize.js";
import { emitChatSeen, emitChatUpdated } from "../services/realtimeService.js";
import { z } from "zod";

const CHAT_TYPES = {
  STATUS: "chat_status_change",
  REPLY: "chat_reply",
  ESCALATED: "chat_escalated",
};

const CHAT_STATUSES = ["Sent", "Seen", "Replied", "Resolved", "Closed", "Reopened"];
const CHAT_CONTEXT_TYPES = ["General", "Order", "Prescription", "Product Question", "Complaint"];
const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const optionalMessageFields = {
  message: z.string().trim().max(2000).optional(),
  body: z.string().trim().max(2000).optional(),
  attachmentIds: z.array(objectIdSchema).max(4).optional()
};
const chatIdParams = z.object({ id: objectIdSchema }).strict();

export const chatIdSchema = z.object({ params: chatIdParams });
export const createChatSchema = z.object({
  body: z.object({
    customer: objectIdSchema.optional(),
    subject: z.string().trim().max(160).optional(),
    contextType: z.enum(CHAT_CONTEXT_TYPES).optional(),
    contextId: objectIdSchema.optional(),
    ...optionalMessageFields
  }).strict()
});
export const addChatMessageSchema = z.object({
  params: chatIdParams,
  body: z.object(optionalMessageFields).strict()
});
export const assignChatSchema = z.object({
  params: chatIdParams,
  body: z.object({
    assignedTo: objectIdSchema.optional(),
    status: z.enum(CHAT_STATUSES).optional()
  }).strict()
});
export const updateChatSchema = z.object({
  params: chatIdParams,
  body: z.object({
    status: z.enum(CHAT_STATUSES).optional(),
    internalNote: z.string().trim().max(2000).optional()
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one chat update")
});
export const rateChatSchema = z.object({
  params: chatIdParams,
  body: z.object({
    score: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).optional()
  }).strict()
});
export const chatbotSchema = z.object({
  body: z.object({
    message: z.string().trim().max(1000).optional()
  }).strict()
});

export const listChats = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = req.user.role === "Customer" ? { customer: req.user._id } : {};
  if (req.query.status) filters.status = req.query.status;
  if (req.query.contextType) filters.contextType = req.query.contextType;
  Object.assign(filters, buildTextSearch(req.query.search, ["subject", "messages.body"]));

  const [docs, total] = await Promise.all([
    ChatConversation.find(filters)
      .populate("customer assignedTo", "name email phone role")
      .sort("-updatedAt")
      .skip(skip)
      .limit(limit),
    ChatConversation.countDocuments(filters)
  ]);

  res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
});

export const getChatDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const messagePage = positiveInteger(req.query.messagePage, 1);
  const messageLimit = Math.min(positiveInteger(req.query.messageLimit, 50), 100);
  const filters = { _id: id };
  if (req.user.role === "Customer") filters.customer = req.user._id;
  const conversation = await ChatConversation.findOne(filters)
    .populate("customer assignedTo", "name email phone role")
    .populate("messages.sender", "name email");
  if (!conversation) throw new ApiError(404, "Conversation not found");

  // Mark messages from the OTHER party as seen.
  // Customer viewing → marks admin/staff/system messages as seen.
  // Admin/staff viewing → marks customer messages as seen.
  const isCustomer = req.user.role === "Customer";
  let changed = false;
  conversation.messages.forEach((msg) => {
    if (!msg.seenAt) {
      const isOtherParty = isCustomer
        ? msg.senderRole !== "Customer"
        : msg.senderRole === "Customer";
      if (isOtherParty) {
        msg.seenAt = new Date();
        changed = true;
      }
    }
  });
  if (changed) {
    await conversation.save();
    emitChatSeen(conversation._id);
  }

  const payload = conversation.toObject();
  const totalMessages = payload.messages?.length || 0;
  const end = Math.max(totalMessages - ((messagePage - 1) * messageLimit), 0);
  const start = Math.max(end - messageLimit, 0);
  payload.messages = (payload.messages || []).slice(start, end);
  payload.messageMeta = {
    total: totalMessages,
    page: messagePage,
    limit: messageLimit,
    hasMoreBefore: start > 0,
    hasMoreAfter: end < totalMessages
  };

  res.json({ success: true, data: { ...payload, unreadCount: 0 } });
});

export const createChat = asyncHandler(async (req, res) => {
  const customer = req.user?.role === "Customer" ? req.user._id : req.body.customer;
  if (!customer || !(await User.exists({ _id: customer, role: "Customer", status: "Active" }))) {
    throw new ApiError(400, "Select an active customer account for this support conversation");
  }
  const message = sanitizePlainText(req.body.message || req.body.body, { maxLength: 2000 });
  const attachmentAssets = await resolveChatAttachmentAssets(req);
  const attachments = serializeChatAttachments(attachmentAssets);
  if (!message && !attachments.length) throw new ApiError(400, "A message or attachment is required");

  const autoReply = buildAutoReply(message || "Attachment shared for pharmacist review.", await getChatbotKnowledge());
  const onDutyStaff = await findOnDutyChatStaff();
  const conversation = await ChatConversation.create({
    ...(customer ? { customer } : {}),
    subject: sanitizePlainText(req.body.subject || "Support request", { maxLength: 160 }) || "Support request",
    contextType: req.body.contextType || "General",
    contextId: req.body.contextId,
    messages: [
      {
        sender: req.user._id,
        senderRole: req.user.role,
        body: message || "Attachment shared.",
        attachments
      },
      {
        senderRole: "System",
        body: autoReply.reply
      }
    ],
    autoReplySent: true,
    status: autoReply.safetyEscalation ? "Sent" : "Replied",
    ...(onDutyStaff ? { assignedTo: onDutyStaff._id } : {})
  });
  try {
    await claimChatAttachments(attachmentAssets, conversation._id);
  } catch (error) {
    await conversation.deleteOne();
    throw error;
  }

  await createNotification({
    ...(onDutyStaff ? { recipient: onDutyStaff._id } : { audience: "Admin" }),
    type: autoReply.safetyEscalation ? CHAT_TYPES.ESCALATED : CHAT_TYPES.REPLY,
    title: autoReply.safetyEscalation ? "Medical question escalated" : "New support conversation",
    message: autoReply.safetyEscalation
      ? "A customer submitted a medical question. A pharmacist/admin must review before any guidance is given."
      : "A customer started a support conversation.",
    relatedModel: "ChatConversation",
    relatedId: conversation._id,
    link: `/admin/chat/${conversation._id}`
  });

  const populated = await ChatConversation.findById(conversation._id)
    .populate("customer assignedTo", "name email phone role");

  emitChatUpdated(populated);
  res.status(201).json({ success: true, data: { conversation: populated, autoReply } });
});

export const addMessage = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const filters = { _id: id };
  if (req.user.role === "Customer") filters.customer = req.user._id;

  const conversation = await ChatConversation.findOne(filters);
  if (!conversation) throw new ApiError(404, "Conversation not found");

  const content = sanitizePlainText(req.body.message || req.body.body, { maxLength: 2000 });
  const attachmentAssets = await resolveChatAttachmentAssets(req, conversation._id);
  const attachments = serializeChatAttachments(attachmentAssets);
  if (!content && !attachments.length) throw new ApiError(400, "Message body or attachment is required");

  conversation.messages.push({
    sender: req.user._id,
    senderRole: req.user.role,
    body: content || "Attachment shared.",
    attachments
  });
  const followUpAutoReply = req.user.role === "Customer" && content
    ? buildAutoReply(content)
    : null;
  if (followUpAutoReply?.safetyEscalation) {
    conversation.messages.push({
      senderRole: "System",
      body: followUpAutoReply.reply
    });
  }

  const newStatus = req.user.role === "Customer" ? "Sent" : "Replied";
  conversation.status = newStatus;
  const newlyClaimedAttachmentIds = await claimChatAttachments(attachmentAssets, conversation._id);
  try {
    await conversation.save();
  } catch (error) {
    await releaseChatAttachmentClaims(newlyClaimedAttachmentIds, conversation._id);
    throw error;
  }

  const populated = await ChatConversation.findById(conversation._id)
    .populate("customer assignedTo", "name email phone role");

  // Notify the other party
  const isCustomerReplying = req.user.role === "Customer";
  const medicalFollowUp = isCustomerReplying && followUpAutoReply?.safetyEscalation;
  const notifyTitle = medicalFollowUp
    ? "Medical question escalated"
    : isCustomerReplying
    ? "New message from customer"
    : "Support replied to your chat";

  if (isCustomerReplying) {
    await createNotification({
      ...(populated.assignedTo?._id ? { recipient: populated.assignedTo._id } : { audience: "Admin" }),
      type: medicalFollowUp ? CHAT_TYPES.ESCALATED : CHAT_TYPES.REPLY,
      title: notifyTitle,
      message: medicalFollowUp
        ? "A customer submitted a medical follow-up. A pharmacist/admin must review before any guidance is given."
        : (content || "Attachment shared.").substring(0, 200),
      relatedModel: "ChatConversation",
      relatedId: conversation._id,
      link: `/admin/chat/${conversation._id}`
    });
  } else if (populated.customer?._id) {
    await createNotification({
      recipient: populated.customer._id,
      audience: "Customer",
      type: CHAT_TYPES.REPLY,
      title: notifyTitle,
      message: (content || "Attachment shared.").substring(0, 200),
      relatedModel: "ChatConversation",
      relatedId: conversation._id,
      link: `/chat/${conversation._id}`,
      email: populated.customer.email || undefined
    });
  }

  emitChatUpdated(populated);
  res.json({ success: true, data: populated });
});

export const assignChat = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const assignedTo = req.body.assignedTo || req.user._id;
  const status = req.body.status || "Seen";
  if (!CHAT_STATUSES.includes(status)) throw new ApiError(400, "Invalid chat status");
  const assignee = await User.findOne({
    _id: assignedTo,
    role: { $in: ["Super Admin", "Admin", "Pharmacist / Staff"] },
    status: "Active"
  });
  if (!assignee) throw new ApiError(400, "Chat assignee must be an active pharmacy staff account");

  const conversation = await ChatConversation.findByIdAndUpdate(
    id,
    {
      assignedTo,
      status
    },
    { new: true, runValidators: true }
  ).populate("customer assignedTo", "name email phone role");
  if (!conversation) throw new ApiError(404, "Conversation not found");

  if (conversation.customer?._id) {
    await createNotification({
      recipient: conversation.customer._id,
      type: CHAT_TYPES.STATUS,
      title: "Your support chat has been updated",
      message: `Status: ${conversation.status}${conversation.assignedTo?.name ? ` · Assigned to ${conversation.assignedTo.name}` : ""}.`,
      relatedModel: "ChatConversation",
      relatedId: conversation._id,
      link: `/chat/${conversation._id}`
    });
  }

  emitChatUpdated(conversation);
  res.json({ success: true, data: conversation });
});

export const updateChat = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const update = {};
  const push = {};

  if (req.body.status !== undefined) {
    if (!CHAT_STATUSES.includes(req.body.status)) throw new ApiError(400, "Invalid chat status");
    update.status = req.body.status;
  }

  const internalNote = sanitizePlainText(req.body.internalNote, { maxLength: 2000 });
  if (internalNote) {
    push.internalNotes = {
      note: internalNote,
      createdBy: req.user._id,
      createdAt: new Date()
    };
  }

  if (Object.keys(update).length === 0 && Object.keys(push).length === 0) {
    throw new ApiError(400, "No chat updates provided");
  }

  const changes = {};
  if (Object.keys(update).length) changes.$set = update;
  if (Object.keys(push).length) changes.$push = push;

  const conversation = await ChatConversation.findByIdAndUpdate(
    id,
    changes,
    { new: true, runValidators: true }
  ).populate("customer assignedTo", "name email phone role");
  if (!conversation) throw new ApiError(404, "Conversation not found");

  emitChatUpdated(conversation);
  res.json({ success: true, data: conversation });
});

export const resolveChat = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const filters = req.user.role === "Customer" ? { _id: id, customer: req.user._id } : { _id: id };
  const conversation = await ChatConversation.findOneAndUpdate(
    filters,
    { status: "Resolved", autoReplySent: true },
    { new: true }
  ).populate("customer assignedTo", "name email phone role");
  if (!conversation) throw new ApiError(404, "Conversation not found");

  if (req.user.role !== "Customer" && conversation.customer?._id) {
    await createNotification({
      recipient: conversation.customer._id,
      audience: "Customer",
      type: CHAT_TYPES.STATUS,
      title: "Support conversation resolved",
      message: "Your conversation has been marked as resolved. You can reopen it if you still have questions.",
      relatedModel: "ChatConversation",
      relatedId: conversation._id,
      link: `/chat/${conversation._id}`
    });
  }

  emitChatUpdated(conversation);
  res.json({ success: true, data: conversation });
});

export const reopenChat = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const filters = req.user.role === "Customer" ? { _id: id, customer: req.user._id } : { _id: id };
  const conversation = await ChatConversation.findOneAndUpdate(
    filters,
    { status: "Reopened" },
    { new: true }
  ).populate("customer assignedTo", "name email phone role");
  if (!conversation) throw new ApiError(404, "Conversation not found");

  emitChatUpdated(conversation);
  res.json({ success: true, data: conversation });
});

export const rateChat = asyncHandler(async (req, res) => {
  if (req.user.role !== "Customer") {
    throw new ApiError(403, "Only customers can rate support conversations");
  }
  const conversation = await ChatConversation.findOne({
    _id: req.params.id,
    customer: req.user._id
  }).populate("customer assignedTo", "name email phone role");
  if (!conversation) throw new ApiError(404, "Conversation not found");
  if (!["Resolved", "Closed"].includes(conversation.status)) {
    throw new ApiError(400, "You can rate a conversation after it has been resolved");
  }

  conversation.customerRating = {
    score: req.validated.body.score,
    comment: sanitizePlainText(req.validated.body.comment, { maxLength: 500 }),
    ratedAt: new Date()
  };
  await conversation.save();

  emitChatUpdated(conversation);
  res.json({ success: true, data: conversation });
});

export const chatbot = asyncHandler(async (req, res) => {
  const message = sanitizePlainText(req.body.message, { maxLength: 1000 });
  const reply = buildAutoReply(message, await getChatbotKnowledge());
  res.json({ success: true, data: reply });
});

async function getChatbotKnowledge() {
  if (Product.db.readyState !== 1) {
    return {};
  }

  const [products, categories, branch, delivery] = await Promise.all([
    Product.find({ isVisible: true })
      .select("name slug brand tags keywords price stockStatus stockQuantity isPrescriptionRequired category")
      .populate("category", "name slug")
      .sort("-soldCount -createdAt")
      .limit(120)
      .lean(),
    Category.find({ status: "Active" }).select("name slug section").sort("displayOrder").lean(),
    BranchSetting.findOne({ key: "default" }).lean(),
    DeliverySetting.findOne({ key: "default" }).lean()
  ]);

  return { products, categories, branch, delivery };
}

async function resolveChatAttachmentAssets(req, conversationId) {
  const ids = [...new Set((req.body.attachmentIds || []).filter(Boolean))].slice(0, 4);
  if (!ids.length) return [];
  if (ids.some((id) => !/^[a-f0-9]{24}$/i.test(String(id)))) {
    throw new ApiError(400, "One or more chat attachment IDs are invalid");
  }
  const assets = await UploadAsset.find({
    _id: { $in: ids },
    owner: req.user._id,
    purpose: "chat_attachment",
    access: "private",
    $or: [
      { relatedId: { $exists: false } },
      ...(conversationId ? [{ relatedModel: "ChatConversation", relatedId: conversationId }] : [])
    ]
  }).lean();
  if (assets.length !== ids.length) throw new ApiError(400, "One or more chat attachments are invalid");
  return assets;
}

function serializeChatAttachments(assets) {
  return assets.map((asset) => ({
    url: asset.secureUrl || asset.url,
    publicId: asset.publicId,
    fileType: asset.format || asset.resourceType || "file"
  }));
}

async function claimChatAttachments(assets, conversationId) {
  if (!assets.length) return [];
  const ids = assets.map((asset) => asset._id);
  const newlyClaimedIds = assets.filter((asset) => !asset.relatedId).map((asset) => asset._id);
  const claim = await UploadAsset.updateMany(
    {
      _id: { $in: ids },
      $or: [
        { relatedId: { $exists: false } },
        { relatedModel: "ChatConversation", relatedId: conversationId }
      ]
    },
    { $set: { relatedModel: "ChatConversation", relatedId: conversationId } }
  );
  if (claim.matchedCount !== ids.length) {
    await releaseChatAttachmentClaims(newlyClaimedIds, conversationId);
    throw new ApiError(409, "One or more chat attachments were already linked. Upload a fresh file and try again.");
  }
  return newlyClaimedIds;
}

async function releaseChatAttachmentClaims(ids, conversationId) {
  if (!ids.length) return;
  await UploadAsset.updateMany(
    { _id: { $in: ids }, relatedModel: "ChatConversation", relatedId: conversationId },
    { $unset: { relatedModel: 1, relatedId: 1 } }
  );
}

async function findOnDutyChatStaff(now = new Date()) {
  const shifts = await StaffShift.find({
    status: { $in: ["Active", "Scheduled"] },
    channel: { $in: ["Chat", "All"] },
    startsAt: { $lte: now },
    endsAt: { $gte: now }
  })
    .populate("staff", "name role status")
    .sort({ status: 1, startsAt: 1 })
    .limit(12);
  return shifts.find((shift) => shift.staff?.status === "Active")?.staff || null;
}

function positiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
