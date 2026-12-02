import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { allowedOrigins, env } from "../config/env.js";
import { User } from "../models/User.js";
import { ChatConversation } from "../models/ChatConversation.js";
import { rewritePrivateAssetLinks } from "./privateAssetAccessService.js";

let io;

export function initializeRealtime(server) {
  io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const bearerToken = authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : null;
      const token =
        readCookie(socket.handshake.headers?.cookie, "accessToken") ||
        socket.handshake.auth?.token ||
        bearerToken;

      if (!token) return next(new Error("Authentication required"));
      const payload = jwt.verify(token, env.JWT_SECRET);
      const user = await User.findById(payload.sub).select("+passwordChangedAt");
      if (!user || user.status !== "Active") return next(new Error("Account is not active"));
      if (user.passwordChangedAt) {
        const changedAtSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
        if (changedAtSec > Number(payload.iat || 0)) return next(new Error("Token is no longer valid"));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.user._id}`);
    if (socket.user.role !== "Customer") socket.join("staff");

    socket.on("chat:join", async ({ conversationId } = {}) => {
      if (!conversationId || !(await canAccessConversation(socket.user, conversationId))) return;
      socket.join(`chat:${conversationId}`);
      socket.emit("chat:joined", { conversationId });
    });

    socket.on("chat:leave", ({ conversationId } = {}) => {
      if (conversationId) socket.leave(`chat:${conversationId}`);
    });

    socket.on("chat:typing", ({ conversationId, typing } = {}) => {
      if (!conversationId || !socket.rooms.has(`chat:${conversationId}`)) return;
      socket.to(`chat:${conversationId}`).emit("chat:typing", {
        conversationId,
        typing: Boolean(typing),
        name: socket.user.name,
        role: socket.user.role
      });
    });
  });

  return io;
}

export function emitChatUpdated(conversation, event = "chat:updated") {
  if (!io || !conversation?._id) return;
  const payload = rewritePrivateAssetLinks(conversation);
  io.to(`chat:${conversation._id}`).emit(event, payload);
  if (conversation.customer?._id || conversation.customer) {
    io.to(`user:${conversation.customer?._id || conversation.customer}`).emit(event, payload);
  }
  io.to("staff").emit(event, payload);
}

export function emitChatSeen(conversationId) {
  if (!io || !conversationId) return;
  io.to(`chat:${conversationId}`).emit("chat:seen", { conversationId });
}

export function emitOrderCreated(order) {
  if (!io || !order) return;
  io.to("staff").emit("order:created", rewritePrivateAssetLinks(order));
}

export function emitPrescriptionUploaded(prescription) {
  if (!io || !prescription) return;
  io.to("staff").emit("prescription:uploaded", rewritePrivateAssetLinks(prescription));
}

export async function closeRealtime() {
  if (io) {
    await io.close();
    io = null;
  }
}

async function canAccessConversation(user, conversationId) {
  const filter = { _id: conversationId };
  if (user.role === "Customer") filter.customer = user._id;
  return Boolean(await ChatConversation.exists(filter));
}

function readCookie(header = "", name) {
  const prefix = `${name}=`;
  return header
    .split(";")
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith(prefix))
    ?.slice(prefix.length);
}
