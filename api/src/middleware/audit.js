import { AuditLog } from "../models/AuditLog.js";

export const auditAction = (actionType, targetType) => async (req, res, next) => {
  res.on("finish", async () => {
    if (!req.user || res.statusCode >= 400) return;
    try {
      await AuditLog.create({
        actor: req.user._id,
        actionType,
        targetType,
        targetRecord: req.params.id,
        metadata: {
          method: req.method,
          path: req.originalUrl
        },
        ip: req.ip,
        userAgent: req.get("user-agent")
      });
    } catch {
      // Audit logging should never break the user-facing request.
    }
  });
  next();
};
