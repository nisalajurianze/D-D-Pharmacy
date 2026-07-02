import { z } from "zod";
import { BackupRun } from "../models/BackupRun.js";
import { runEncryptedCloudBackup, restoreEncryptedCloudBackup } from "../services/cloudBackupService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { getPagination, paginatedResponse } from "../utils/pagination.js";

export const restoreBackupSchema = z.object({
  body: z.object({
    confirmation: z.literal("RESTORE")
  }).strict()
});

export const listBackups = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const [docs, total] = await Promise.all([
    BackupRun.find().select("-lastError").sort("-createdAt").skip(skip).limit(limit),
    BackupRun.countDocuments()
  ]);
  res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
});

export const triggerCloudBackup = asyncHandler(async (req, res) => {
  const backup = await runEncryptedCloudBackup({ actor: req.user._id });
  res.status(201).json({ success: true, data: backup });
});

export const restoreCloudBackup = asyncHandler(async (req, res) => {
  if (req.validated.body.confirmation !== "RESTORE") throw new ApiError(400, "Enter RESTORE to confirm this destructive operation");
  const backup = await restoreEncryptedCloudBackup({ backupId: req.params.id, actor: req.user._id });
  res.json({ success: true, data: backup });
});
