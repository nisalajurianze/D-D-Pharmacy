import { Router } from "express";
import {
  addMessage,
  addChatMessageSchema,
  assignChat,
  assignChatSchema,
  chatbot,
  chatbotSchema,
  createChat,
  createChatSchema,
  getChatDetail,
  chatIdSchema,
  listChats,
  rateChat,
  rateChatSchema,
  reopenChat,
  resolveChat,
  updateChat,
  updateChatSchema
} from "../controllers/chatController.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { authenticate } from "../middleware/auth.js";
import { requireAdmin, requirePermission } from "../middleware/authorize.js";
import { messageRateLimiter } from "../middleware/security.js";
import { validate } from "../middleware/validate.js";

export const chatRoutes = Router();

chatRoutes.use(authenticate);

// Both customers and staff see chats (customers scoped to their own)
chatRoutes.get("/", listChats);
chatRoutes.get("/:id", validate(chatIdSchema), getChatDetail);
chatRoutes.post("/", messageRateLimiter, validate(createChatSchema), createChat);
chatRoutes.post("/:id/messages", messageRateLimiter, validate(addChatMessageSchema), addMessage);
chatRoutes.patch("/:id", requireAdmin, requirePermission(PERMISSIONS.MANAGE_CHAT), validate(updateChatSchema), updateChat);
chatRoutes.patch("/:id/assign", requireAdmin, requirePermission(PERMISSIONS.MANAGE_CHAT), validate(assignChatSchema), assignChat);
chatRoutes.patch("/:id/resolve", validate(chatIdSchema), resolveChat);
chatRoutes.patch("/:id/rating", messageRateLimiter, validate(rateChatSchema), rateChat);
chatRoutes.post("/:id/reopen", validate(chatIdSchema), reopenChat);

// Authenticated standalone chatbot FAQ endpoint.
chatRoutes.post("/bot", messageRateLimiter, validate(chatbotSchema), chatbot);
