import cron from "node-cron";
import { Product } from "../models/Product.js";
import { Order } from "../models/Order.js";
import { AuditLog } from "../models/AuditLog.js";
import { ScheduledJobRun } from "../models/ScheduledJobRun.js";
import { BranchSetting } from "../models/Settings.js";
import { createNotification } from "./notificationService.js";
import { env } from "../config/env.js";
import { runEncryptedCloudBackup } from "./cloudBackupService.js";

let started = false;
const jobs = [];

export function startScheduledJobs() {
  if (started) return;
  started = true;
  runScheduledMaintenance().catch(logScheduledError);
  jobs.push(cron.schedule("0 * * * *", () => runScheduledMaintenance({ includeDailySummary: false }).catch(logScheduledError)));
  jobs.push(cron.schedule("0 18 * * *", () => runDailyRevenueSummary().catch(logScheduledError)));
  if (env.BACKUP_PROVIDER) {
    jobs.push(cron.schedule("0 2 * * *", () => runEncryptedCloudBackup().catch(logScheduledError)));
  }
}

export function stopScheduledJobs() {
  jobs.splice(0).forEach((job) => job.stop());
  started = false;
}

export async function runScheduledMaintenance({ includeDailySummary = true } = {}) {
  const now = new Date();
  const expiryThreshold = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000);
  const [lowStockCount, expiringCount] = await Promise.all([
    Product.countDocuments({ $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] } }),
    Product.countDocuments({ expiryDate: { $gte: now, $lte: expiryThreshold } })
  ]);

  if (lowStockCount > 0) {
    await createScheduledAdminNotification({
      key: `low_stock_alert:${now.toISOString().slice(0, 10)}`,
      type: "low_stock_alert",
      title: "Low stock alert",
      message: `${lowStockCount} product(s) are at or below low-stock threshold.`
    });
  }

  if (expiringCount > 0) {
    await createScheduledAdminNotification({
      key: `expiry_alert:${now.toISOString().slice(0, 10)}`,
      type: "expiry_alert",
      title: "Expiry alert",
      message: `${expiringCount} product(s) expire within 45 days.`
    });
  }

  if (includeDailySummary && now.getHours() >= 18) await runDailyRevenueSummary(now);
}

export async function runDailyRevenueSummary(now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const revenue = await Order.aggregate([
    { $match: { createdAt: { $gte: start }, status: { $ne: "Cancelled" }, "payment.status": "Paid" } },
    { $group: { _id: null, total: { $sum: "$total" }, orders: { $sum: 1 } } }
  ]);
  await createScheduledAdminNotification({
    key: `daily_revenue_summary:${now.toISOString().slice(0, 10)}`,
    type: "daily_revenue_summary",
    title: "Daily revenue summary",
    message: `Today: ${revenue[0]?.orders || 0} paid order(s), Rs. ${Number(revenue[0]?.total || 0).toLocaleString()}.`
  });
}

async function createScheduledAdminNotification({ key, type, title, message }) {
  const claim = await acquireScheduledNotificationClaim(key, type, title);
  if (!claim) return;

  try {
    const branch = await BranchSetting.findOne({ key: "default" }).select("email notificationSettings.emailEnabled").lean();
    const notification = await createNotification({
      audience: "Admin",
      type,
      title,
      message,
      email: branch?.notificationSettings?.emailEnabled === false ? undefined : branch?.email
    });
    await ScheduledJobRun.updateOne(
      { _id: key },
      {
        $set: { completedAt: new Date(), notification: notification?._id },
        $unset: { lockExpiresAt: 1, lastError: 1 }
      }
    );
    await AuditLog.create({
      actionType: "scheduled_notification",
      targetType: "Notification",
      targetRecord: key,
      metadata: { type, title, notification: notification?._id }
    }).catch((error) => {
      console.warn("Scheduled notification audit log failed:", error.message);
    });
  } catch (error) {
    await ScheduledJobRun.updateOne(
      { _id: key, completedAt: { $exists: false } },
      {
        $set: {
          lockExpiresAt: new Date(0),
          lastError: String(error.message || "Scheduled notification failed").slice(0, 1000)
        }
      }
    );
    throw error;
  }
}

async function acquireScheduledNotificationClaim(key, type, title) {
  const now = new Date();
  try {
    return await ScheduledJobRun.findOneAndUpdate(
      {
        _id: key,
        completedAt: { $exists: false },
        $or: [
          { lockExpiresAt: { $exists: false } },
          { lockExpiresAt: { $lte: now } }
        ]
      },
      {
        $set: {
          type,
          title,
          lockExpiresAt: new Date(now.getTime() + 10 * 60 * 1000)
        }
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error?.code === 11000) return null;
    throw error;
  }
}

function logScheduledError(err) {
  console.warn("Scheduled maintenance failed:", err.message);
}
