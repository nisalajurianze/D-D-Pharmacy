import mongoose from "mongoose";

const backupRunSchema = new mongoose.Schema(
  {
    objectKey: { type: String, required: true, unique: true, trim: true, maxlength: 500 },
    provider: { type: String, required: true, trim: true, maxlength: 80 },
    status: { type: String, enum: ["Running", "Completed", "Failed", "Deleted"], default: "Running" },
    encryptedBytes: { type: Number, min: 0 },
    sha256: { type: String, trim: true, maxlength: 64 },
    expiresAt: Date,
    completedAt: Date,
    deletedAt: Date,
    restoredAt: Date,
    triggeredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    restoredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    lastError: { type: String, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

backupRunSchema.index({ status: 1, expiresAt: 1 });
backupRunSchema.index({ createdAt: -1 });

export const BackupRun = mongoose.model("BackupRun", backupRunSchema);
