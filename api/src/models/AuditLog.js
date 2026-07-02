import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    actionType: { type: String, required: true, trim: true, maxlength: 160 },
    targetType: { type: String, trim: true, maxlength: 160 },
    targetRecord: { type: String, trim: true, maxlength: 300 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, trim: true, maxlength: 120 },
    userAgent: { type: String, trim: true, maxlength: 1000 }
  },
  { timestamps: true }
);

auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ actionType: 1, targetType: 1, createdAt: -1 });
auditLogSchema.pre("validate", function validateMetadataSize(next) {
  if (JSON.stringify(this.metadata || {}).length > 20_000) {
    this.invalidate("metadata", "Audit metadata cannot exceed 20000 characters");
  }
  next();
});

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
