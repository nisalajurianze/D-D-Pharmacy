import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { BackupRun } from "../models/BackupRun.js";
import { AuditLog } from "../models/AuditLog.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

const ARCHIVE_CONTENT_TYPE = "application/octet-stream";

export function assertCloudBackupConfigured() {
  if (
    env.BACKUP_PROVIDER !== "presigned-http"
    || !env.BACKUP_PRESIGN_URL
    || !env.BACKUP_API_KEY
    || !/^[a-f0-9]{64}$/i.test(env.BACKUP_ENCRYPTION_KEY)
  ) {
    throw new ApiError(503, "Encrypted cloud backup is not configured");
  }
}

export async function runEncryptedCloudBackup({ actor } = {}) {
  assertCloudBackupConfigured();
  const now = new Date();
  const objectKey = `premium-pharmacy/${now.toISOString().replace(/[:.]/g, "-")}.archive.enc`;
  const backup = await BackupRun.create({
    objectKey,
    provider: env.BACKUP_PROVIDER,
    status: "Running",
    triggeredBy: actor,
    expiresAt: new Date(now.getTime() + env.BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000)
  });

  try {
    const archive = await runMongoTool("mongodump", [`--uri=${env.MONGODB_URI}`, "--archive"], {
      maxStdoutBytes: env.BACKUP_MAX_ARCHIVE_MB * 1024 * 1024
    });
    const encryptedArchive = encryptArchive(archive);
    await putEncryptedArchive(objectKey, encryptedArchive);
    backup.status = "Completed";
    backup.encryptedBytes = encryptedArchive.length;
    backup.sha256 = crypto.createHash("sha256").update(encryptedArchive).digest("hex");
    backup.completedAt = new Date();
    await backup.save();
    await AuditLog.create({
      actor,
      actionType: "cloud_backup_completed",
      targetType: "BackupRun",
      targetRecord: backup._id,
      metadata: { objectKey, encryptedBytes: backup.encryptedBytes, expiresAt: backup.expiresAt }
    });
    await deleteExpiredCloudBackups();
    return backup;
  } catch (error) {
    backup.status = "Failed";
    backup.lastError = String(error.message || "Encrypted cloud backup failed").slice(0, 1000);
    await backup.save().catch(() => {});
    throw error;
  }
}

export async function restoreEncryptedCloudBackup({ backupId, actor }) {
  assertCloudBackupConfigured();
  const backup = await BackupRun.findOne({ _id: backupId, status: "Completed", deletedAt: { $exists: false } });
  if (!backup) throw new ApiError(404, "Completed cloud backup not found");

  const encryptedArchive = await getEncryptedArchive(backup.objectKey);
  if (crypto.createHash("sha256").update(encryptedArchive).digest("hex") !== backup.sha256) {
    throw new ApiError(502, "Cloud backup integrity check failed");
  }
  const archive = decryptArchive(encryptedArchive);
  await runMongoTool("mongorestore", [`--uri=${env.MONGODB_URI}`, "--archive", "--drop"], { stdin: archive });
  backup.restoredAt = new Date();
  backup.restoredBy = actor;
  await backup.save();
  await AuditLog.create({
    actor,
    actionType: "cloud_backup_restored",
    targetType: "BackupRun",
    targetRecord: backup._id,
    metadata: { objectKey: backup.objectKey }
  });
  return backup;
}

export async function deleteExpiredCloudBackups(now = new Date()) {
  if (!env.BACKUP_PROVIDER) return { deletedCount: 0 };
  assertCloudBackupConfigured();
  const expired = await BackupRun.find({ status: "Completed", expiresAt: { $lte: now }, deletedAt: { $exists: false } }).limit(100);
  let deletedCount = 0;
  for (const backup of expired) {
    await deleteEncryptedArchive(backup.objectKey);
    backup.status = "Deleted";
    backup.deletedAt = new Date();
    await backup.save();
    deletedCount += 1;
  }
  return { deletedCount };
}

function encryptArchive(archive) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", Buffer.from(env.BACKUP_ENCRYPTION_KEY, "hex"), iv);
  const encrypted = Buffer.concat([cipher.update(archive), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

function decryptArchive(payload) {
  if (payload.length < 29) throw new ApiError(502, "Cloud backup archive is malformed");
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const encrypted = payload.subarray(28);
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", Buffer.from(env.BACKUP_ENCRYPTION_KEY, "hex"), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  } catch {
    throw new ApiError(502, "Cloud backup decryption failed");
  }
}

async function putEncryptedArchive(objectKey, archive) {
  const signed = await requestPresignedUrl("put", objectKey);
  await providerFetch(signed.url, {
    method: "PUT",
    headers: { "Content-Type": ARCHIVE_CONTENT_TYPE, ...(signed.headers || {}) },
    body: archive
  });
}

async function getEncryptedArchive(objectKey) {
  const signed = await requestPresignedUrl("get", objectKey);
  const response = await providerFetch(signed.url, { method: "GET", headers: signed.headers });
  return Buffer.from(await response.arrayBuffer());
}

async function deleteEncryptedArchive(objectKey) {
  const signed = await requestPresignedUrl("delete", objectKey);
  await providerFetch(signed.url, { method: "DELETE", headers: signed.headers });
}

async function requestPresignedUrl(operation, objectKey) {
  const response = await providerFetch(env.BACKUP_PRESIGN_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.BACKUP_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ operation, objectKey, contentType: ARCHIVE_CONTENT_TYPE })
  });
  const data = await response.json().catch(() => ({}));
  if (!data.url || !String(data.url).startsWith("https://")) throw new ApiError(502, "Backup presign provider returned an unsafe URL");
  return { url: data.url, headers: data.headers && typeof data.headers === "object" ? data.headers : undefined };
}

async function providerFetch(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new ApiError(502, `Backup storage provider rejected the request (${response.status})`);
    return response;
  } catch (error) {
    if (error.name === "AbortError") throw new ApiError(504, "Backup storage provider timed out");
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, "Backup storage provider request failed");
  } finally {
    clearTimeout(timeout);
  }
}

function runMongoTool(command, args, { stdin, maxStdoutBytes = 4 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const output = [];
    const errors = [];
    let outputBytes = 0;
    child.stdout.on("data", (chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > maxStdoutBytes) {
        child.kill();
        reject(new ApiError(413, "MongoDB archive exceeds configured backup size limit"));
        return;
      }
      output.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      if (errors.reduce((sum, item) => sum + item.length, 0) < 16_384) errors.push(chunk);
    });
    child.on("error", () => reject(new ApiError(503, `${command} is not installed in the API runtime`)));
    child.on("close", (code) => {
      if (code !== 0) return reject(new ApiError(502, `${command} failed: ${Buffer.concat(errors).toString("utf8").slice(0, 500)}`));
      resolve(Buffer.concat(output));
    });
    if (stdin) child.stdin.end(stdin);
    else child.stdin.end();
  });
}
