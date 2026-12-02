import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { getLowStockAlerts, getExpiryAlerts, getInventorySummary, getStockMovementLogs, lookupInventoryProduct, adjustStock, adjustStockSchema, bulkPriceUpdate, importProductsCsv, recordInitialProductStockMovements, recordProductStockMovements, validateProductEditorStockAllocations, assertProductCanBeDeleted } from "../controllers/productController.js";
import { createBranchInventory, createBranchInventorySchema, deleteEmptyBranchInventory, updateBranchInventory, updateBranchInventorySchema } from "../controllers/branchInventoryController.js";
import { appendComplaintInternalNote, appendSupplierInternalNote, internalNoteSchema, moderateReviewPhoto, refreshReviewProductRating, reviewPhotoModerationSchema, stampProductQuestionAnswer, validateActiveStaffRecord } from "../controllers/adminCareController.js";
import { assertBranchCanBeDeleted, assertCategoryCanBeDeleted, assertCustomRoleCanBeDeleted, assertCustomRoleCanBeUpdated, assertSupplierCanBeDeleted, keepSingleDefaultBranch, preventHistoricalRecordDelete } from "../controllers/adminIntegrityController.js";
import {
  createPurchaseOrder,
  createPurchaseOrderSchema,
  deleteDraftPurchaseOrder,
  receivePurchaseOrder,
  receivePurchaseOrderSchema,
  updatePurchaseOrder,
  updatePurchaseOrderSchema
} from "../controllers/purchaseOrderController.js";
import { dashboardOverview, salesAnalytics, customerAnalytics, revenueAnalytics, inventoryAnalytics, prescriptionAnalytics, couponAnalytics } from "../controllers/analyticsController.js";
import { createCrudController } from "../controllers/crudController.js";
import { exportCsv } from "../controllers/exportController.js";
import { listBackups, restoreBackupSchema, restoreCloudBackup, triggerCloudBackup } from "../controllers/backupController.js";
import { listNotifications, markNotificationRead, markAllNotificationsRead, getUnreadNotificationCount, streamNotifications } from "../controllers/notificationController.js";
import { createNotification } from "../services/notificationService.js";
import { sendEmail } from "../services/emailService.js";
import { recalculateCustomerSegments, sendSegmentNotification } from "../controllers/crmController.js";
import { reviewMedicineSubscription } from "../controllers/subscriptionController.js";
import { settingsModels, updateSettings, updateUserStatus, getBranchSettings, getDeliverySettings, getLoyaltySettings, getUploadPolicySettings } from "../controllers/settingsController.js";
import { issuePasswordReset } from "../controllers/authController.js";
import { adminListDeletionRequests, adminProcessDeletionRequest, adminProcessDeletionSchema } from "../controllers/privacyController.js";
import { PERMISSIONS } from "../constants/permissions.js";
import { authenticate } from "../middleware/auth.js";
import { requireAdmin, requirePermission } from "../middleware/authorize.js";
import { auditAction } from "../middleware/audit.js";
import { cacheMiddleware } from "../config/cache.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { validate } from "../middleware/validate.js";
import { AdvertisingPost } from "../models/AdvertisingPost.js";
import { AuditLog } from "../models/AuditLog.js";
import { Branch } from "../models/Branch.js";
import { BranchInventory } from "../models/BranchInventory.js";
import { AvailabilityRequest } from "../models/AvailabilityRequest.js";
import { Category } from "../models/Category.js";
import { ChatConversation } from "../models/ChatConversation.js";
import { CannedResponse } from "../models/CannedResponse.js";
import { ComplaintReturn } from "../models/ComplaintReturn.js";
import { ConsultationRequest } from "../models/ConsultationRequest.js";
import { ContentBlock } from "../models/ContentBlock.js";
import { Coupon } from "../models/Coupon.js";
import { Faq } from "../models/Faq.js";
import { HealthTip } from "../models/HealthTip.js";
import { Notification } from "../models/Notification.js";
import { NotificationTemplate } from "../models/NotificationTemplate.js";
import { MedicineSubscription } from "../models/MedicineSubscription.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { ProductQuestion } from "../models/ProductQuestion.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { Review } from "../models/Review.js";
import { Role } from "../models/Role.js";
import { StaffShift } from "../models/StaffShift.js";
import { StockMovement } from "../models/StockMovement.js";
import { Supplier } from "../models/Supplier.js";
import { Task } from "../models/Task.js";
import { UploadAsset } from "../models/UploadAsset.js";
import { User, normalizePhoneNumber } from "../models/User.js";
import { sanitizePlainText } from "../utils/sanitize.js";
import { assertAdminCanManageUser } from "../utils/adminUserAccess.js";

export const adminRoutes = Router();
const objectIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const notificationLinkSchema = z.union([
  z.literal(""),
  z.string().trim().max(500).refine(
    (value) => value.startsWith("/") || value.startsWith("https://"),
    "Notification link must use an internal path or https://"
  )
]);
const notificationCreateSchema = z.object({
  body: z.object({
    recipient: objectIdSchema.optional(),
    audience: z.enum(["Customer", "Admin", "Staff", "All"]).optional(),
    type: z.string().trim().min(1).max(80).optional(),
    title: z.string().trim().min(1).max(160),
    message: z.string().trim().min(1).max(2000),
    link: notificationLinkSchema.optional(),
    relatedModel: z.string().trim().max(80).optional(),
    relatedId: objectIdSchema.optional(),
    email: z.string().trim().email().max(254).optional()
  }).strict()
});
const notificationUpdateSchema = z.object({
  body: z.object({
    type: z.string().trim().min(1).max(80).optional(),
    title: z.string().trim().min(1).max(160).optional(),
    message: z.string().trim().min(1).max(2000).optional(),
    link: notificationLinkSchema.optional()
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one notification update")
});
const templatePreviewSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(254).optional(),
    variables: z.record(z.string().max(80), z.union([z.string().max(500), z.number(), z.boolean(), z.null()])).optional()
  }).strict()
});
const userAdminUpdateSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().trim().max(32).optional(),
    role: z.enum(["Super Admin", "Admin", "Pharmacist / Staff", "Customer"]).optional(),
    status: z.enum(["Active", "Suspended", "Deactivated", "Pending Verification"]).optional(),
    loyaltyPoints: z.number().int().min(0).max(10_000_000).optional(),
    permissions: z.array(z.enum(Object.values(PERMISSIONS))).max(Object.keys(PERMISSIONS).length).optional(),
    permissionProfile: z.union([objectIdSchema, z.literal("")]).optional(),
    customerTags: z.array(z.string().trim().min(1).max(60)).max(30).optional()
  }).strict().refine((body) => Object.keys(body).length > 0, "Enter at least one user update")
});
const userStatusUpdateSchema = z.object({
  body: z.object({
    status: z.enum(["Active", "Suspended", "Deactivated", "Pending Verification"])
  }).strict()
});
const customerImportSchema = z.object({
  body: z.object({
    csv: z.string().trim().min(1).max(500_000)
  }).strict()
});

function addRecurrenceInterval(date, frequency, interval = 1) {
  const next = new Date(date);
  if (frequency === "Daily") next.setDate(next.getDate() + interval);
  if (frequency === "Weekly") next.setDate(next.getDate() + (interval * 7));
  if (frequency === "Monthly") next.setMonth(next.getMonth() + interval);
  return next;
}

async function scheduleNextRecurringTask(task, req, previousDoc) {
  if (previousDoc?.status === "Resolved" || task.status !== "Resolved") return;
  if (!task.recurrence?.enabled || task.recurrence.frequency === "None") return;

  const interval = Math.max(1, Number(task.recurrence.interval || 1));
  const nextDueAt = task.recurrence.nextRunAt || addRecurrenceInterval(task.dueAt || new Date(), task.recurrence.frequency, interval);
  if (task.recurrence.endsAt && new Date(nextDueAt) > new Date(task.recurrence.endsAt)) return;

  await Task.create({
    title: task.title,
    description: task.description,
    assignedTo: task.assignedTo,
    assignedBy: req.user?._id || task.assignedBy,
    contextType: task.contextType,
    contextId: task.contextId,
    status: "Assigned",
    dueAt: nextDueAt,
    priority: task.priority,
    recurrence: {
      enabled: true,
      frequency: task.recurrence.frequency,
      interval,
      nextRunAt: addRecurrenceInterval(nextDueAt, task.recurrence.frequency, interval),
      endsAt: task.recurrence.endsAt
    }
  });
}

function renderTemplatePreview(template, variables = {}) {
  const replace = (value = "") => String(value || "").replace(/\{\{(\w+)\}\}/g, (_, token) => variables[token] ?? "");
  return {
    subject: replace(template.subject || template.title || ""),
    title: replace(template.title || template.subject || ""),
    body: replace(template.body || "")
  };
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const categoryReorderSchema = z.object({
  body: z.object({
    items: z.array(z.object({
      id: objectIdSchema,
      displayOrder: z.number().int().min(0).max(100_000)
    }).strict()).min(1).max(500).refine((items) => new Set(items.map((item) => item.id)).size === items.length, {
      message: "Category reorder items must not contain duplicate IDs"
    })
  }).strict()
});

adminRoutes.use(authenticate, requireAdmin);

// Dashboard & analytics — cached to reduce DB load (11+ queries per hit)
adminRoutes.get("/dashboard", requirePermission(PERMISSIONS.VIEW_ANALYTICS), cacheMiddleware(60_000), dashboardOverview);
adminRoutes.get("/analytics/sales", requirePermission(PERMISSIONS.VIEW_ANALYTICS), cacheMiddleware(60_000), salesAnalytics);
adminRoutes.get("/analytics/customers", requirePermission(PERMISSIONS.VIEW_ANALYTICS), cacheMiddleware(60_000), customerAnalytics);
adminRoutes.get("/analytics/revenue", requirePermission(PERMISSIONS.VIEW_ANALYTICS), cacheMiddleware(60_000), revenueAnalytics);
adminRoutes.get("/analytics/inventory", requirePermission(PERMISSIONS.VIEW_ANALYTICS), cacheMiddleware(60_000), inventoryAnalytics);
adminRoutes.get("/analytics/prescriptions", requirePermission(PERMISSIONS.VIEW_ANALYTICS), cacheMiddleware(60_000), prescriptionAnalytics);
adminRoutes.get("/analytics/coupons", requirePermission(PERMISSIONS.VIEW_ANALYTICS), cacheMiddleware(60_000), couponAnalytics);
adminRoutes.get("/exports/:type", requirePermission(PERMISSIONS.EXPORT_REPORTS), auditAction("export_csv", "Export"), exportCsv);
adminRoutes.get("/backups", requirePermission(PERMISSIONS.EXPORT_REPORTS), listBackups);
adminRoutes.post("/backups/run", requirePermission(PERMISSIONS.MANAGE_SETTINGS), auditAction("trigger_cloud_backup", "BackupRun"), triggerCloudBackup);
adminRoutes.post("/backups/:id/restore", requirePermission(PERMISSIONS.MANAGE_SETTINGS), validate(restoreBackupSchema), auditAction("restore_cloud_backup", "BackupRun"), restoreCloudBackup);
adminRoutes.get("/privacy/deletions", requirePermission(PERMISSIONS.MANAGE_USERS), adminListDeletionRequests);
adminRoutes.post("/privacy/deletions/:id", requirePermission(PERMISSIONS.MANAGE_USERS), validate(adminProcessDeletionSchema), adminProcessDeletionRequest);
adminRoutes.get("/notifications", listNotifications);
adminRoutes.get("/notifications/stream", streamNotifications);
adminRoutes.get("/notifications/unread-count", getUnreadNotificationCount);
adminRoutes.post(
  "/notifications",
  requirePermission(PERMISSIONS.MANAGE_NOTIFICATIONS),
  validate(notificationCreateSchema),
  auditAction("create_notification", "Notification"),
  asyncHandler(async (req, res) => {
    const body = req.validated.body;
    if (body.recipient && !(await User.exists({ _id: body.recipient }))) {
      throw new ApiError(400, "Notification recipient not found");
    }
    const notification = await createNotification({
      recipient: body.recipient,
      audience: body.audience || "Customer",
      type: body.type || "admin",
      title: sanitizePlainText(body.title, { maxLength: 160 }),
      message: sanitizePlainText(body.message, { maxLength: 2000 }),
      link: body.link,
      relatedModel: body.relatedModel,
      relatedId: body.relatedId,
      email: body.email
    });
    res.status(201).json({ success: true, data: notification });
  })
);
adminRoutes.get(
  "/notifications/:id",
  requirePermission(PERMISSIONS.MANAGE_NOTIFICATIONS),
  asyncHandler(async (req, res) => {
    const notification = await Notification.findById(req.params.id).populate("recipient", "name email role");
    if (!notification) throw new ApiError(404, "Notification not found");
    const safeNotification = notification.toObject();
    const recipientId = String(safeNotification.recipient?._id || safeNotification.recipient || "");
    if (recipientId && recipientId !== String(req.user._id) && /token=/i.test(safeNotification.link || "")) {
      safeNotification.link = safeNotification.link.split("?")[0];
    }
    res.json({ success: true, data: safeNotification });
  })
);
adminRoutes.patch("/notifications/:id/read", markNotificationRead);
adminRoutes.patch("/notifications/read-all", markAllNotificationsRead);
adminRoutes.patch(
  "/notifications/:id",
  requirePermission(PERMISSIONS.MANAGE_NOTIFICATIONS),
  validate(notificationUpdateSchema),
  auditAction("update_notification", "Notification"),
  asyncHandler(async (req, res) => {
    const update = { ...req.validated.body };
    if (update.phone !== undefined) update.phoneNormalized = normalizePhoneNumber(update.phone);
    if (update.title !== undefined) update.title = sanitizePlainText(update.title, { maxLength: 160 });
    if (update.message !== undefined) update.message = sanitizePlainText(update.message, { maxLength: 2000 });
    const notification = await Notification.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!notification) throw new ApiError(404, "Notification not found");
    res.json({ success: true, data: notification });
  })
);
adminRoutes.delete(
  "/notifications/:id",
  requirePermission(PERMISSIONS.MANAGE_NOTIFICATIONS),
  auditAction("delete_notification", "Notification"),
  asyncHandler(async (req, res) => {
    const deleted = await Notification.findByIdAndDelete(req.params.id);
    if (!deleted) throw new ApiError(404, "Notification not found");
    res.json({ success: true, data: { id: req.params.id } });
  })
);
adminRoutes.post(
  "/users/import-csv",
  requirePermission(PERMISSIONS.MANAGE_USERS),
  validate(customerImportSchema),
  auditAction("import_customers_csv", "User"),
  asyncHandler(async (req, res) => {
    const rows = parseCsvRows(req.validated.body.csv);
    if (!rows.length) throw new ApiError(400, "CSV has no customer rows");

    const imported = [];
    const skipped = [];
    for (const [index, row] of rows.entries()) {
      try {
        const email = String(row.email || row.Email || "").trim().toLowerCase();
        const name = String(row.name || row.Name || "").trim();
        if (!email || !name) throw new Error("name and email are required");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("email is invalid");
        const rawStatus = row.status || row.Status;
        const rawPhone = row.phone ?? row.Phone;
        const rawPoints = row.loyaltyPoints ?? row.loyalty ?? row.points;
        const parsedStatus = rawStatus && ["Active", "Suspended", "Deactivated", "Pending Verification"].includes(rawStatus)
          ? rawStatus
          : undefined;
        const parsedPoints = rawPoints !== undefined && String(rawPoints).trim() !== ""
          ? Math.max(0, Number.parseInt(rawPoints, 10) || 0)
          : undefined;

        const existing = await User.findOne({ email });
        if (existing && existing.role !== "Customer") throw new Error("email belongs to a staff/admin account");
        if (existing) {
          existing.name = name;
          if (rawPhone !== undefined && String(rawPhone).trim() !== "") existing.phone = String(rawPhone).trim();
          if (parsedStatus !== undefined) existing.status = parsedStatus;
          if (parsedPoints !== undefined) existing.loyaltyPoints = parsedPoints;
          await existing.save();
          imported.push(existing._id);
        } else {
          const user = new User({
            name,
            email,
            phone: String(rawPhone || "").trim(),
            role: "Customer",
            status: parsedStatus || "Pending Verification",
            loyaltyPoints: parsedPoints ?? 0,
            password: crypto.randomBytes(24).toString("hex")
          });
          await user.save();
          imported.push(user._id);
        }
      } catch (err) {
        skipped.push({ row: index + 2, reason: err.message });
      }
    }

    res.status(201).json({ success: true, data: { importedCount: imported.length, skipped } });
  })
);
adminRoutes.patch("/users/:id/status", requirePermission(PERMISSIONS.MANAGE_USERS), validate(userStatusUpdateSchema), auditAction("update_user_status", "User"), updateUserStatus);
adminRoutes.post(
  "/users/:id/send-password-reset",
  requirePermission(PERMISSIONS.MANAGE_USERS),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    await assertAdminCanManageUser(req.user, user);

    await issuePasswordReset(user, {
      actor: req.user._id,
      ip: req.ip,
      userAgent: req.get("user-agent"),
      actionType: "admin_password_reset_requested"
    });

    return res.json({ success: true, data: null });
  })
);
adminRoutes.patch(
  "/users/:id",
  requirePermission(PERMISSIONS.MANAGE_USERS),
  validate(userAdminUpdateSchema),
  auditAction("update_user", "User"),
  asyncHandler(async (req, res) => {
    const target = await User.findById(req.params.id);
    if (!target) throw new ApiError(404, "User not found");
    const update = { ...req.validated.body };
    if (update.phone !== undefined) update.phoneNormalized = normalizePhoneNumber(update.phone);
    if (update.permissionProfile && !(await Role.exists({ _id: update.permissionProfile, status: "Active", systemRole: false }))) {
      throw new ApiError(400, "Select an active custom permission profile");
    }
    await assertAdminCanManageUser(req.user, target, update);
    const mutation = { $set: { ...update } };
    if (update.status && update.status !== "Active") {
      mutation.$set.activeSessions = [];
      mutation.$unset = { ...(mutation.$unset || {}), refreshTokenHash: 1 };
    }
    if (update.permissionProfile === "") {
      delete mutation.$set.permissionProfile;
      mutation.$unset = { ...(mutation.$unset || {}), permissionProfile: 1 };
    }
    const user = await User.findByIdAndUpdate(req.params.id, mutation, { new: true, runValidators: true })
      .select("name email phone role status loyaltyPoints permissions permissionProfile customerTags internalNotes avatar createdAt")
      .populate("permissionProfile", "name permissions status");
    if (!user) throw new ApiError(404, "User not found");
    res.json({ success: true, data: user });
  })
);
adminRoutes.post("/crm/segments/recalculate", requirePermission(PERMISSIONS.MANAGE_USERS), auditAction("recalculate_crm_segments", "User"), recalculateCustomerSegments);
adminRoutes.post("/crm/segments/notify", requirePermission(PERMISSIONS.MANAGE_NOTIFICATIONS), auditAction("notify_crm_segment", "Notification"), sendSegmentNotification);

// Settings get routes — no audit on reads (audit tracks mutations only)
adminRoutes.get("/settings/branch", requirePermission(PERMISSIONS.MANAGE_SETTINGS), getBranchSettings);
adminRoutes.get("/settings/delivery", requirePermission(PERMISSIONS.MANAGE_SETTINGS), getDeliverySettings);
adminRoutes.get("/settings/loyalty", requirePermission(PERMISSIONS.MANAGE_SETTINGS), getLoyaltySettings);
adminRoutes.get("/settings/uploadPolicy", requirePermission(PERMISSIONS.MANAGE_SETTINGS), getUploadPolicySettings);

for (const [key, Model] of Object.entries(settingsModels)) {
  adminRoutes.put(`/settings/${key}`, requirePermission(PERMISSIONS.MANAGE_SETTINGS), auditAction(`update_${key}_settings`, "Settings"), updateSettings(Model));
}

mountResource("/products", Product, {
  permission: PERMISSIONS.MANAGE_PRODUCTS,
  searchFields: ["name", "brand", "sku", "barcode", "tags", "keywords"],
  filterFields: ["stockStatus", "isVisible", "isFeatured", "isBestSelling", "isSpecialOffer", "category"],
  populate: ["category", "supplier"],
  blockedFields: ["soldCount", "ratingAverage", "ratingCount", "stockStatus", "branchAllocationVersion", "internalNotes"],
  saveOnUpdate: true,
  transactionalMutations: true,
  beforeUpdate: validateProductEditorStockAllocations,
  afterCreate: recordInitialProductStockMovements,
  afterUpdate: recordProductStockMovements,
  beforeRemove: assertProductCanBeDeleted
});
adminRoutes.post("/products/import-csv", requirePermission(PERMISSIONS.MANAGE_PRODUCTS), auditAction("import_products_csv", "Product"), importProductsCsv);
adminRoutes.post("/products/bulk-price", requirePermission(PERMISSIONS.MANAGE_PRODUCTS), auditAction("bulk_price_update", "Product"), bulkPriceUpdate);
adminRoutes.patch(
  "/categories/reorder",
  requirePermission(PERMISSIONS.MANAGE_CATEGORIES),
  validate(categoryReorderSchema),
  auditAction("reorder_categories", "Category"),
  asyncHandler(async (req, res) => {
    const items = req.validated.body.items;
    if (await Category.countDocuments({ _id: { $in: items.map((item) => item.id) } }) !== items.length) {
      throw new ApiError(400, "One or more categories were not found");
    }
    await Category.bulkWrite(items.map((item) => ({
      updateOne: {
        filter: { _id: item.id },
        update: { $set: { displayOrder: item.displayOrder } }
      }
    })));
    res.json({ success: true, data: { updatedCount: items.length } });
  })
);
mountResource("/categories", Category, {
  permission: PERMISSIONS.MANAGE_CATEGORIES,
  searchFields: ["name", "description", "section"],
  filterFields: ["status", "section"],
  populate: ["parent"],
  beforeRemove: assertCategoryCanBeDeleted
});
mountResource("/inventory/stock-movements", StockMovement, {
  permission: PERMISSIONS.MANAGE_INVENTORY,
  searchFields: ["reason"],
  filterFields: ["product", "admin"],
  populate: ["product", "branch", "admin", "linkedOrder"],
  readOnly: true
});
adminRoutes.get("/inventory/low-stock", requirePermission(PERMISSIONS.MANAGE_INVENTORY), getLowStockAlerts);
adminRoutes.get("/inventory/expiry-alerts", requirePermission(PERMISSIONS.MANAGE_INVENTORY), getExpiryAlerts);
adminRoutes.get("/inventory/summary", requirePermission(PERMISSIONS.MANAGE_INVENTORY), getInventorySummary);
adminRoutes.get("/inventory/lookup/:code", requirePermission(PERMISSIONS.MANAGE_INVENTORY), lookupInventoryProduct);
adminRoutes.get("/inventory/movements", requirePermission(PERMISSIONS.MANAGE_INVENTORY), getStockMovementLogs);
adminRoutes.patch("/products/:id/stock", requirePermission(PERMISSIONS.MANAGE_INVENTORY), validate(adjustStockSchema), auditAction("adjust_stock", "Product"), adjustStock);
mountResource("/users", User, {
  permission: PERMISSIONS.MANAGE_USERS,
  searchFields: ["name", "email", "phone"],
  filterFields: ["role", "status", "crmSegments"],
  select: "name email phone role status loyaltyPoints permissions permissionProfile customerTags internalNotes avatar createdAt",
  populate: [{ path: "permissionProfile", select: "name permissions status" }],
  readOnly: true
});
mountResource("/branches", Branch, {
  permission: PERMISSIONS.MANAGE_SETTINGS,
  searchFields: ["name", "code", "address"],
  filterFields: ["status", "isDefault"],
  afterCreate: keepSingleDefaultBranch,
  afterUpdate: keepSingleDefaultBranch,
  beforeRemove: assertBranchCanBeDeleted
});
mountResource("/branch-inventory", BranchInventory, {
  permission: PERMISSIONS.MANAGE_INVENTORY,
  searchFields: ["batchNumber", "notes"],
  filterFields: ["branch", "product", "stockStatus"],
  populate: ["branch", "product"],
  readOnly: true
});
adminRoutes.post("/branch-inventory", requirePermission(PERMISSIONS.MANAGE_INVENTORY), validate(createBranchInventorySchema), auditAction("create_branch_inventory", "BranchInventory"), createBranchInventory);
adminRoutes.patch("/branch-inventory/:id", requirePermission(PERMISSIONS.MANAGE_INVENTORY), validate(updateBranchInventorySchema), auditAction("update_branch_inventory", "BranchInventory"), updateBranchInventory);
adminRoutes.delete("/branch-inventory/:id", requirePermission(PERMISSIONS.MANAGE_INVENTORY), auditAction("delete_branch_inventory", "BranchInventory"), deleteEmptyBranchInventory);
mountResource("/roles", Role, {
  permission: PERMISSIONS.MANAGE_ROLES,
  searchFields: ["name", "description"],
  filterFields: ["status", "systemRole"],
  blockedFields: ["systemRole", "updatedBy"],
  createActorFields: ["updatedBy"],
  updateActorFields: ["updatedBy"],
  saveOnUpdate: true,
  beforeUpdate: assertCustomRoleCanBeUpdated,
  beforeRemove: assertCustomRoleCanBeDeleted
});
mountResource("/product-questions", ProductQuestion, {
  permission: PERMISSIONS.MANAGE_CHAT,
  searchFields: ["question", "answer", "customerName"],
  filterFields: ["status", "product"],
  populate: ["product", "customer", "answeredBy"],
  blockedFields: ["product", "customer", "customerName", "email", "question", "answeredBy", "answeredAt", "helpfulVoters", "safetyNoteAcknowledged"],
  afterUpdate: stampProductQuestionAnswer,
  beforeRemove: preventHistoricalRecordDelete("question")
});
mountResource("/chats", ChatConversation, {
  permission: PERMISSIONS.MANAGE_CHAT,
  searchFields: ["subject", "messages.body"],
  filterFields: ["status", "contextType", "assignedTo"],
  populate: ["customer", "assignedTo"],
  readOnly: true
});
mountResource("/canned-responses", CannedResponse, {
  permission: PERMISSIONS.MANAGE_CHAT,
  searchFields: ["title", "category", "body"],
  filterFields: ["status", "category", "safetyLevel"],
  populate: ["createdBy"],
  blockedFields: ["createdBy"],
  createActorFields: ["createdBy"]
});
adminRoutes.post("/complaints/:id/internal-notes", requirePermission(PERMISSIONS.MANAGE_ORDERS), validate(internalNoteSchema), auditAction("append_complaint_internal_note", "ComplaintReturn"), appendComplaintInternalNote);
mountResource("/complaints", ComplaintReturn, {
  permission: PERMISSIONS.MANAGE_ORDERS,
  searchFields: ["reason", "message"],
  filterFields: ["status", "type"],
  populate: ["customer", "order", "assignedTo"],
  blockedFields: ["customer", "order", "type", "reason", "attachment", "internalNotes"],
  saveOnUpdate: true,
  beforeUpdate: async (doc, req, previousDoc) => {
    await validateActiveStaffRecord(doc, req, previousDoc);
    if (doc.adminReply && doc.adminReply !== previousDoc?.adminReply) {
      doc.repliedBy = req.user?._id;
      doc.repliedAt = new Date();
    }
  },
  afterUpdate: async (doc, _req, previousDoc) => {
    if (!doc.customer) return;
    const statusChanged = doc.status !== previousDoc?.status;
    const replyChanged = Boolean(doc.adminReply && doc.adminReply !== previousDoc?.adminReply);
    if (!statusChanged && !replyChanged) return;
    const userDoc = await User.findById(doc.customer).select("email").lean();
    await createNotification({
      recipient: doc.customer,
      type: "complaint_updated",
      title: `Support ticket ${doc.status}`,
      message: replyChanged ? doc.adminReply : `Your complaint/return is now ${doc.status}.`,
      relatedModel: "ComplaintReturn",
      relatedId: doc._id,
      link: "/complaints",
      email: userDoc?.email
    }).catch(() => {});
  },
  beforeRemove: preventHistoricalRecordDelete("complaint")
});
adminRoutes.patch("/reviews/:id/photos/:photoId", requirePermission(PERMISSIONS.MANAGE_PRODUCTS), validate(reviewPhotoModerationSchema), auditAction("moderate_review_photo", "Review"), moderateReviewPhoto);
mountResource("/reviews", Review, {
  permission: PERMISSIONS.MANAGE_PRODUCTS,
  searchFields: ["text"],
  filterFields: ["status", "product"],
  populate: ["product", "customer"],
  blockedFields: ["product", "customer", "photos"],
  afterUpdate: refreshReviewProductRating,
  beforeRemove: preventHistoricalRecordDelete("review")
});
mountResource("/coupons", Coupon, {
  permission: PERMISSIONS.MANAGE_COUPONS,
  searchFields: ["code"],
  filterFields: ["active", "discountType"],
  blockedFields: ["createdBy", "usedCount"],
  createActorFields: ["createdBy"],
  saveOnUpdate: true
});
adminRoutes.post("/suppliers/:id/internal-notes", requirePermission(PERMISSIONS.MANAGE_SUPPLIERS), validate(internalNoteSchema), auditAction("append_supplier_internal_note", "Supplier"), appendSupplierInternalNote);
mountResource("/suppliers", Supplier, {
  permission: PERMISSIONS.MANAGE_SUPPLIERS,
  searchFields: ["name", "contactPerson", "phone", "email"],
  filterFields: ["status"],
  blockedFields: ["internalNotes"],
  beforeRemove: assertSupplierCanBeDeleted
});
adminRoutes.post(
  "/purchase-orders",
  requirePermission(PERMISSIONS.MANAGE_SUPPLIERS),
  validate(createPurchaseOrderSchema),
  auditAction("create_purchase_order", "PurchaseOrder"),
  createPurchaseOrder
);
adminRoutes.patch(
  "/purchase-orders/:id",
  requirePermission(PERMISSIONS.MANAGE_SUPPLIERS),
  validate(updatePurchaseOrderSchema),
  auditAction("update_purchase_order", "PurchaseOrder"),
  updatePurchaseOrder
);
adminRoutes.delete(
  "/purchase-orders/:id",
  requirePermission(PERMISSIONS.MANAGE_SUPPLIERS),
  auditAction("delete_purchase_order", "PurchaseOrder"),
  deleteDraftPurchaseOrder
);
mountResource("/purchase-orders", PurchaseOrder, {
  permission: PERMISSIONS.MANAGE_SUPPLIERS,
  searchFields: ["poNumber", "notes"],
  filterFields: ["status", "supplier"],
  populate: ["supplier", "branch", "createdBy", "items.product"],
  readOnly: true
});
adminRoutes.post(
  "/purchase-orders/:id/receive",
  requirePermission(PERMISSIONS.MANAGE_SUPPLIERS),
  requirePermission(PERMISSIONS.MANAGE_INVENTORY),
  validate(receivePurchaseOrderSchema),
  auditAction("receive_purchase_order", "PurchaseOrder"),
  receivePurchaseOrder
);
mountResource("/staff-shifts", StaffShift, {
  permission: PERMISSIONS.MANAGE_TASKS,
  searchFields: ["roleLabel", "channel", "notes"],
  filterFields: ["status", "channel", "staff"],
  populate: ["staff"],
  saveOnUpdate: true,
  afterCreate: validateActiveStaffRecord,
  beforeUpdate: validateActiveStaffRecord
});
adminRoutes.patch(
  "/medicine-subscriptions/:id/review",
  requirePermission(PERMISSIONS.MANAGE_ORDERS),
  auditAction("review_medicine_subscription", "MedicineSubscription"),
  reviewMedicineSubscription
);
mountResource("/medicine-subscriptions", MedicineSubscription, {
  permission: PERMISSIONS.MANAGE_ORDERS,
  searchFields: ["items.productName", "pharmacistNotes"],
  filterFields: ["status", "branch", "customer", "assignedTo"],
  populate: ["customer", "branch", "assignedTo", "items.product"],
  readOnly: true
});
mountResource("/content", ContentBlock, {
  permission: PERMISSIONS.MANAGE_CONTENT,
  searchFields: ["key", "title", "subtitle", "body"],
  filterFields: ["type", "status"],
  populate: ["foregroundProduct"],
  createActorFields: ["updatedBy"],
  updateActorFields: ["updatedBy"]
});
mountResource("/advertising-posts", AdvertisingPost, {
  permission: PERMISSIONS.MANAGE_CONTENT,
  searchFields: ["title", "subtitle"],
  filterFields: ["status"],
  blockedFields: ["createdBy"],
  createActorFields: ["createdBy"]
});
mountResource("/health-tips", HealthTip, {
  permission: PERMISSIONS.MANAGE_CONTENT,
  searchFields: ["title", "excerpt", "body", "tags"],
  filterFields: ["status"],
  blockedFields: ["author"],
  createActorFields: ["author"]
});
mountResource("/faqs", Faq, {
  permission: PERMISSIONS.MANAGE_CONTENT,
  searchFields: ["question", "answer", "category"],
  filterFields: ["status", "category"],
  createActorFields: ["updatedBy"],
  updateActorFields: ["updatedBy"]
});
adminRoutes.post(
  "/notification-templates/:id/preview-send",
  requirePermission(PERMISSIONS.MANAGE_NOTIFICATIONS),
  validate(templatePreviewSchema),
  auditAction("preview_notification_template", "NotificationTemplate"),
  asyncHandler(async (req, res) => {
    const template = await NotificationTemplate.findById(req.params.id);
    if (!template) throw new ApiError(404, "Template not found");

    const rendered = renderTemplatePreview(template, req.validated.body.variables || {});
    let emailSent = false;
    if (req.validated.body.email) {
      const response = await sendEmail({
        to: req.validated.body.email,
        subject: rendered.subject || rendered.title || `Preview: ${template.key}`,
        html: `<p>${escapeHtml(rendered.body).replace(/\n/g, "<br>")}</p>`,
        text: rendered.body
      });
      emailSent = Boolean(response);
    }

    res.json({ success: true, data: { rendered, emailSent } });
  })
);
mountResource("/notification-templates", NotificationTemplate, {
  permission: PERMISSIONS.MANAGE_NOTIFICATIONS,
  searchFields: ["key", "subject", "title", "body"],
  filterFields: ["channel", "status"],
  createActorFields: ["updatedBy"],
  updateActorFields: ["updatedBy"]
});
mountResource("/availability-requests", AvailabilityRequest, {
  permission: PERMISSIONS.MANAGE_PRODUCTS,
  searchFields: ["name", "email", "phone"],
  filterFields: ["status", "product"],
  populate: ["product", "customer"]
});
mountResource("/consultations", ConsultationRequest, {
  permission: PERMISSIONS.MANAGE_CHAT,
  searchFields: ["name", "phone", "message"],
  filterFields: ["status", "preference", "assignedTo"],
  populate: ["customer", "assignedTo"],
  saveOnUpdate: true,
  afterCreate: validateActiveStaffRecord,
  beforeUpdate: validateActiveStaffRecord
});
mountResource("/tasks", Task, {
  permission: PERMISSIONS.MANAGE_TASKS,
  searchFields: ["title", "description"],
  filterFields: ["status", "priority", "assignedTo", "contextType"],
  populate: ["assignedTo", "assignedBy"],
  blockedFields: ["assignedBy"],
  createActorFields: ["assignedBy"],
  saveOnUpdate: true,
  afterCreate: validateActiveStaffRecord,
  beforeUpdate: validateActiveStaffRecord,
  afterUpdate: scheduleNextRecurringTask
});
mountResource("/uploads", UploadAsset, {
  permission: PERMISSIONS.MANAGE_UPLOAD_POLICY,
  searchFields: ["originalName", "purpose", "relatedModel"],
  filterFields: ["purpose", "access", "relatedModel"],
  populate: ["owner"],
  readOnly: true
});
mountResource("/audit-logs", AuditLog, {
  permission: PERMISSIONS.VIEW_AUDIT_LOGS,
  searchFields: ["actionType", "targetType", "targetRecord"],
  filterFields: ["actionType", "targetType", "actor"],
  populate: ["actor"],
  readOnly: true
});
mountResource("/payments", Order, {
  permission: PERMISSIONS.MANAGE_PAYMENTS,
  searchFields: ["orderNumber", "customerSnapshot.name", "customerSnapshot.phone"],
  filterFields: ["payment.status", "payment.method"],
  populate: ["customer"],
  readOnly: true
});

function mountResource(path, Model, options) {
  const controller = createCrudController(Model, options);
  const permission = requirePermission(options.permission);

  adminRoutes.get(path, permission, controller.list);
  adminRoutes.get(`${path}/:id`, permission, controller.getById);
  if (options.readOnly) return;

  adminRoutes.post(path, permission, auditAction(`create${path.replace(/\W+/g, "_")}`, Model.modelName), controller.create);
  adminRoutes.patch(`${path}/:id`, permission, auditAction(`update${path.replace(/\W+/g, "_")}`, Model.modelName), controller.update);
  adminRoutes.delete(`${path}/:id`, permission, auditAction(`delete${path.replace(/\W+/g, "_")}`, Model.modelName), controller.remove);
}

function parseCsvRows(csv) {
  const cleanCsv = String(csv || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const pushCell = () => {
    row.push(cell.trim());
    cell = "";
  };
  const pushRow = () => {
    if (row.length || cell) {
      pushCell();
      rows.push(row);
      row = [];
    }
  };

  for (let index = 0; index < cleanCsv.length; index += 1) {
    const char = cleanCsv[index];
    const next = cleanCsv[index + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      pushCell();
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      pushRow();
    } else {
      cell += char;
    }
  }
  pushRow();
  const [headers = [], ...body] = rows;
  return body
    .filter((cells) => cells.some(Boolean))
    .map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index] || ""])));
}
