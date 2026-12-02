import cron from "node-cron";
import { Product } from "../models/Product.js";
import { Order } from "../models/Order.js";
import { AuditLog } from "../models/AuditLog.js";
import { ScheduledJobRun } from "../models/ScheduledJobRun.js";
import { BranchSetting } from "../models/Settings.js";
import { UploadAsset } from "../models/UploadAsset.js";
import { createNotification } from "./notificationService.js";
import { sendEmail } from "./emailService.js";
import { env } from "../config/env.js";
import { runEncryptedCloudBackup } from "./cloudBackupService.js";

let started = false;
const jobs = [];

export function startScheduledJobs() {
  if (started) return;

  // Prevent running scheduled jobs in PM2/cluster secondary instances
  const isPrimaryInstance =
    process.env.NODE_APP_INSTANCE === undefined ||
    process.env.NODE_APP_INSTANCE === "0" ||
    process.env.pm_id === undefined ||
    process.env.pm_id === "0";

  if (!isPrimaryInstance) {
    console.log("Scheduled jobs skipped on secondary cluster instance.");
    return;
  }

  started = true;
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

export async function purgeOrphanedUploadAssets(hoursOld = 48) {
  try {
    const threshold = new Date(Date.now() - hoursOld * 60 * 60 * 1000);
    const result = await UploadAsset.deleteMany({
      $or: [
        { relatedId: { $exists: false } },
        { relatedId: null }
      ],
      createdAt: { $lte: threshold }
    });
    return result.deletedCount || 0;
  } catch (error) {
    console.warn("Purge orphaned upload assets failed:", error.message);
    return 0;
  }
}

export async function runScheduledMaintenance({ includeDailySummary = true } = {}) {
  const now = new Date();
  await purgeOrphanedUploadAssets().catch(() => {});
  const expiryThreshold = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000);
  
  const LIMIT = 5000;
  const [lowStockProducts, expiringProducts, branch] = await Promise.all([
    Product.find({ $expr: { $lte: ["$stockQuantity", "$lowStockThreshold"] } }).limit(LIMIT).lean(),
    Product.find({ expiryDate: { $gte: now, $lte: expiryThreshold } }).limit(LIMIT).lean(),
    BranchSetting.findOne({ key: "default" }).select("email notificationSettings.emailEnabled").lean()
  ]);

  const lowStockCount = lowStockProducts.length;
  const expiringCount = expiringProducts.length;

  if (lowStockCount > 0) {
    let attachments = undefined;
    if (branch?.email && branch?.notificationSettings?.emailEnabled !== false) {
      const csvHeader = "SKU,Product Name,Stock Quantity,Low Stock Threshold\n";
      const csvBody = lowStockProducts.map(p => `"${p.sku}","${p.name}",${p.stockQuantity},${p.lowStockThreshold}`).join("\n");
      const csvContent = Buffer.from(csvHeader + csvBody).toString("base64");
      
      attachments = [{
        filename: `low_stock_report_${now.toISOString().slice(0, 10)}.csv`,
        content: csvContent
      }];
    }

    await createScheduledAdminNotification({
      key: `low_stock_alert:${now.toISOString().slice(0, 10)}`,
      type: "low_stock_alert",
      title: "Low stock alert",
      message: `${lowStockCount} product(s) are at or below low-stock threshold.`,
      attachments
    });
  }

  if (expiringCount > 0) {
    let attachments = undefined;
    if (branch?.email && branch?.notificationSettings?.emailEnabled !== false) {
      const csvHeader = "SKU,Product Name,Stock Quantity,Expiry Date\n";
      const csvBody = expiringProducts.map(p => `"${p.sku}","${p.name}",${p.stockQuantity},${new Date(p.expiryDate).toISOString().slice(0, 10)}`).join("\n");
      const csvContent = Buffer.from(csvHeader + csvBody).toString("base64");
      
      attachments = [{
        filename: `expiry_report_${now.toISOString().slice(0, 10)}.csv`,
        content: csvContent
      }];
    }

    await createScheduledAdminNotification({
      key: `expiry_alert:${now.toISOString().slice(0, 10)}`,
      type: "expiry_alert",
      title: "Expiry alert",
      message: `${expiringCount} product(s) expire within 45 days.`,
      attachments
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

async function createScheduledAdminNotification({ key, type, title, message, attachments }) {
  const claim = await acquireScheduledNotificationClaim(key, type, title);
  if (!claim) return;

  try {
    const branch = await BranchSetting.findOne({ key: "default" }).select("email notificationSettings.emailEnabled").lean();
    
    // Explicitly send email if attachments are present because createNotification does not handle attachments
    if (attachments && branch?.email && branch?.notificationSettings?.emailEnabled !== false) {
      await sendEmail({
        to: branch.email,
        subject: title,
        html: `<p>${message}</p>`,
        text: message,
        attachments
      }).catch(err => console.error("Failed to send scheduled report email with attachments:", err));
    }

    const notification = await createNotification({
      audience: "Admin",
      type,
      title,
      message,
      email: attachments ? undefined : (branch?.notificationSettings?.emailEnabled === false ? undefined : branch?.email)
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
