import { Notification } from "../models/Notification.js";
import { NotificationRead } from "../models/NotificationRead.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const clients = new Map();

function audiencesForRole(role) {
  if (role === "Customer") return ["Customer", "All"];
  if (role === "Pharmacist / Staff") return ["Staff", "All"];
  return ["Admin", "Staff", "All"];
}

const unaddressedFilter = { $or: [{ recipient: { $exists: false } }, { recipient: null }] };

function notificationVisibilityFilters(req) {
  return {
    $or: [
      { recipient: req.user._id },
      { ...unaddressedFilter, audience: { $in: audiencesForRole(req.user.role) } }
    ]
  };
}

async function notificationFilters(req, unreadOnly = false) {
  const filters = notificationVisibilityFilters(req);
  if (unreadOnly) {
    const audienceReads = await NotificationRead.distinct("notification", { user: req.user._id });
    filters.$or = [
      { recipient: req.user._id, readAt: { $exists: false } },
      {
        ...unaddressedFilter,
        audience: { $in: audiencesForRole(req.user.role) },
        _id: { $nin: audienceReads }
      }
    ];
  }
  if (req.query.type) {
    const groups = {
      order: ["order", "delivery", "pickup", "dispatch"],
      prescription: ["prescription", "rx"],
      payment: ["payment", "receipt", "invoice"],
      promotion: ["promotion", "promo", "offer", "coupon", "sale"],
      support: ["chat", "complaint", "consultation", "question"]
    };
    const selected = String(req.query.type).toLowerCase();
    const patterns = groups[selected] || [selected];
    filters.type = { $regex: patterns.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), $options: "i" };
  }
  return filters;
}

export const streamNotifications = (req, res) => {
  const user = req.user;
  const userId = String(user._id);
  const role = user.role;

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive"
  });

  // Send initial ping to keep connection alive
  res.write("data: {\"type\":\"ping\"}\n\n");

  if (!clients.has(userId)) {
    clients.set(userId, { role, connections: new Set() });
  }
  clients.get(userId).connections.add(res);

  const keepAliveInterval = setInterval(() => {
    try {
      res.write("data: {\"type\":\"ping\"}\n\n");
    } catch {
      clearInterval(keepAliveInterval);
    }
  }, 30000);

  req.on("close", () => {
    clearInterval(keepAliveInterval);
    const clientData = clients.get(userId);
    if (clientData) {
      clientData.connections.delete(res);
      if (clientData.connections.size === 0) {
        clients.delete(userId);
      }
    }
  });
};

export const broadcastNotification = (notification) => {
  const dataString = `data: ${JSON.stringify(notification)}\n\n`;

  const safeWrite = (streamSet, res) => {
    try {
      if (!res.writableEnded) res.write(dataString);
    } catch {
      streamSet.delete(res);
    }
  };

  // Send to specific recipient
  if (notification.recipient) {
    const recipientId = String(notification.recipient);
    const clientData = clients.get(recipientId);
    if (clientData) {
      for (const res of clientData.connections) {
        safeWrite(clientData.connections, res);
      }
    }
  }

  // Send to audience
  if (!notification.recipient && notification.audience) {
    const audience = notification.audience; // "Customer", "Admin", "Staff", "All"
    for (const [, clientData] of clients.entries()) {
      let matches = false;
      if (audience === "All") {
        matches = true;
      } else if (audience === "Admin" && ["Super Admin", "Admin"].includes(clientData.role)) {
        matches = true;
      } else if (audience === "Staff" && ["Super Admin", "Admin", "Pharmacist / Staff"].includes(clientData.role)) {
        matches = true;
      } else if (audience === "Customer" && clientData.role === "Customer") {
        matches = true;
      }

      if (matches) {
        for (const res of clientData.connections) {
          safeWrite(clientData.connections, res);
        }
      }
    }
  }
};

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filters = await notificationFilters(req, req.query.unread === "true");

  const [docs, total] = await Promise.all([
    Notification.find(filters).sort("-createdAt").skip(skip).limit(limit),
    Notification.countDocuments(filters)
  ]);
  const personalizedDocs = await personalizeAudienceReads(docs, req.user._id);

  res.json({ success: true, data: paginatedResponse({ docs: personalizedDocs, total, page, limit }) });
});

export const getUnreadNotificationCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments(await notificationFilters(req, true));
  res.json({ success: true, data: { unreadCount: count } });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOne({ _id: req.params.id, ...notificationVisibilityFilters(req) });
  if (!notification) return res.status(404).json({ success: false, message: "Notification not found" });
  if (notification.recipient) {
    notification.readAt = new Date();
    await notification.save();
  } else {
    await NotificationRead.findOneAndUpdate(
      { notification: notification._id, user: req.user._id },
      { $setOnInsert: { readAt: new Date() } },
      { upsert: true, new: true }
    );
  }
  const [personalized] = await personalizeAudienceReads([notification], req.user._id);
  res.json({ success: true, data: personalized });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, readAt: { $exists: false } }, { readAt: new Date() });
  const audienceNotifications = await Notification.find({
    recipient: { $exists: false },
    audience: { $in: audiencesForRole(req.user.role) }
  }).select("_id");
  if (audienceNotifications.length) {
    await NotificationRead.bulkWrite(audienceNotifications.map((notification) => ({
      updateOne: {
        filter: { notification: notification._id, user: req.user._id },
        update: { $setOnInsert: { readAt: new Date() } },
        upsert: true
      }
    })));
  }
  res.json({ success: true });
});

async function personalizeAudienceReads(docs, userId) {
  const audienceIds = docs.filter((doc) => !doc.recipient).map((doc) => doc._id);
  const reads = audienceIds.length
    ? await NotificationRead.find({ notification: { $in: audienceIds }, user: userId }).lean()
    : [];
  const readByNotification = new Map(reads.map((read) => [String(read.notification), read.readAt]));
  return docs.map((doc) => {
    const output = doc.toObject ? doc.toObject() : { ...doc };
    if (!doc.recipient) output.readAt = readByNotification.get(String(doc._id));
    return output;
  });
}
