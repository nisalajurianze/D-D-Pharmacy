import { User } from "../models/User.js";
import { Order } from "../models/Order.js";
import { createNotification } from "../services/notificationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { sanitizePlainText } from "../utils/sanitize.js";
import { z } from "zod";

const SEGMENTS = ["VIP", "At Risk", "New", "High Value", "Regular"];
const navigationLinkSchema = z.string().trim().max(500).refine(
  (value) => value.startsWith("/") || value.startsWith("https://"),
  "Notification link must use an internal path or https://"
);
const segmentNotificationSchema = z.object({
  segment: z.enum(SEGMENTS),
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(2000),
  link: navigationLinkSchema.optional().default("/shop"),
  type: z.string().trim().min(1).max(80).optional().default("promotion")
}).strict();

export const recalculateCustomerSegments = asyncHandler(async (_req, res) => {
  const now = Date.now();
  const stats = await Order.aggregate([
    { $match: { customer: { $ne: null }, status: "Completed" } },
    { $group: { _id: "$customer", totalSpent: { $sum: "$total" }, lastOrderAt: { $max: "$createdAt" } } }
  ]);
  const statMap = new Map(stats.map((stat) => [String(stat._id), stat]));

  const batchSize = 1000;
  let skip = 0;
  let updatedCount = 0;

  while (true) {
    const customers = await User.find({ role: "Customer" })
      .select("_id createdAt")
      .skip(skip)
      .limit(batchSize)
      .lean();

    if (!customers.length) break;

    const writes = customers.map((customer) => {
      const stat = statMap.get(String(customer._id));
      const segments = [];
      if (now - new Date(customer.createdAt).getTime() <= 30 * 24 * 60 * 60 * 1000) segments.push("New");
      if ((stat?.totalSpent || 0) >= 100000) segments.push("VIP");
      else if ((stat?.totalSpent || 0) >= 50000) segments.push("High Value");
      if (stat?.lastOrderAt && now - new Date(stat.lastOrderAt).getTime() >= 90 * 24 * 60 * 60 * 1000) segments.push("At Risk");
      if (!segments.length) segments.push("Regular");
      return {
        updateOne: {
          filter: { _id: customer._id },
          update: { $set: { crmSegments: segments } }
        }
      };
    });

    await User.bulkWrite(writes);
    updatedCount += customers.length;
    skip += batchSize;
  }

  res.json({ success: true, data: { updatedCustomers: updatedCount } });
});

export const sendSegmentNotification = asyncHandler(async (req, res) => {
  const parsed = segmentNotificationSchema.safeParse(req.body);
  if (!parsed.success) throw new ApiError(400, "Enter a valid CRM notification", parsed.error.flatten());
  const { segment, link, type } = parsed.data;
  const title = sanitizePlainText(parsed.data.title, { maxLength: 160 });
  const message = sanitizePlainText(parsed.data.message, { maxLength: 2000 });

  const batchSize = 500;
  let skip = 0;
  let recipientsCount = 0;

  while (true) {
    const customers = await User.find({
      role: "Customer",
      status: "Active",
      crmSegments: segment,
      "notificationPreferences.promotions": { $ne: false }
    })
      .select("_id email phone")
      .skip(skip)
      .limit(batchSize)
      .lean();

    if (!customers.length) break;

    const CHUNK_SIZE = 15;
    for (let i = 0; i < customers.length; i += CHUNK_SIZE) {
      const chunk = customers.slice(i, i + CHUNK_SIZE);
      await Promise.all(chunk.map((customer) => createNotification({
        recipient: customer._id,
        audience: "Customer",
        type,
        title,
        message,
        link,
        email: customer.email,
        phone: customer.phone
      })));
    }

    recipientsCount += customers.length;
    skip += batchSize;
  }

  res.status(201).json({ success: true, data: { segment, recipients: recipientsCount } });
});
