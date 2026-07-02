import { User } from "../models/User.js";
import { ApiError } from "./ApiError.js";

export async function assertAdminCanManageUser(actor, target, changes = {}) {
  if (!target) throw new ApiError(404, "User not found");

  const actorIsSuperAdmin = actor?.role === "Super Admin";
  const targetIsSuperAdmin = target.role === "Super Admin";
  const actorIsTarget = String(actor?._id || "") === String(target._id);
  const changesRole = changes.role !== undefined && changes.role !== target.role;
  const changesPermissions = changes.permissions !== undefined
    && !sameStringSet(changes.permissions, target.permissions);
  const changesPermissionProfile = changes.permissionProfile !== undefined
    && String(changes.permissionProfile || "") !== String(target.permissionProfile?._id || target.permissionProfile || "");

  if (!actorIsSuperAdmin) {
    if (targetIsSuperAdmin) {
      throw new ApiError(403, "Only a Super Admin can manage a Super Admin account");
    }
    if (changesRole || changesPermissions || changesPermissionProfile) {
      throw new ApiError(403, "Only a Super Admin can change account roles, permissions, or permission profiles");
    }
  }

  if (actorIsTarget && changesRole) {
    throw new ApiError(400, "You cannot change your own account role");
  }
  if (actorIsTarget && changes.status !== undefined && changes.status !== "Active") {
    throw new ApiError(400, "You cannot deactivate your own account");
  }

  const removesActiveSuperAdmin = targetIsSuperAdmin
    && target.status === "Active"
    && (
      (changesRole && changes.role !== "Super Admin")
      || (changes.status !== undefined && changes.status !== "Active")
    );
  if (!removesActiveSuperAdmin) return;

  const remainingActiveSuperAdmins = await User.countDocuments({
    _id: { $ne: target._id },
    role: "Super Admin",
    status: "Active"
  });
  if (!remainingActiveSuperAdmins) {
    throw new ApiError(400, "Keep at least one active Super Admin account");
  }
}

function sameStringSet(left = [], right = []) {
  const normalize = (values) => [...new Set((values || []).map(String))].sort();
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}
