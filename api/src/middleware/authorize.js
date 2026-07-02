import { ROLE_PERMISSIONS } from "../constants/permissions.js";
import { ApiError } from "../utils/ApiError.js";

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new ApiError(403, "You do not have access to this resource"));
  }
  return next();
};

export const requirePermission = (...permissions) => (req, _res, next) => {
  if (!req.user) return next(new ApiError(401, "Authentication required"));
  const inherited = ROLE_PERMISSIONS[req.user.role] || [];
  const explicit = req.user.permissions || [];
  const permissionSet = new Set(req.user.effectivePermissions?.() || [...inherited, ...explicit]);
  const allowed = permissions.every((permission) => permissionSet.has(permission));

  if (!allowed) return next(new ApiError(403, "Insufficient permissions"));
  return next();
};

export const requireAdmin = (req, _res, next) => {
  if (!req.user || req.user.role === "Customer") {
    return next(new ApiError(403, "Admin access required"));
  }
  return next();
};
