import { ApiError } from "../utils/ApiError.js";
import { Branch } from "../models/Branch.js";
import { BranchInventory } from "../models/BranchInventory.js";
import { Category } from "../models/Category.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { User } from "../models/User.js";

export async function keepSingleDefaultBranch(branch) {
  if (!branch.isDefault) return;
  await Branch.updateMany({ _id: { $ne: branch._id }, isDefault: true }, { $set: { isDefault: false } });
}

export async function assertBranchCanBeDeleted(branch) {
  if (branch.isDefault) throw new ApiError(400, "Choose another default branch before deleting this branch");
  const linked = (await Promise.all([
    BranchInventory.exists({ branch: branch._id }),
    Order.exists({ branch: branch._id }),
    PurchaseOrder.exists({ branch: branch._id }),
    User.exists({ selectedBranch: branch._id })
  ])).some(Boolean);
  if (linked) throw new ApiError(400, "This branch is referenced by inventory, orders, purchase orders, or customers and cannot be deleted");
}

export async function assertCategoryCanBeDeleted(category) {
  if (await Product.exists({ category: category._id }) || await Category.exists({ parent: category._id })) {
    throw new ApiError(400, "Move linked products and subcategories before deleting this category");
  }
}

export async function assertSupplierCanBeDeleted(supplier) {
  if (await Product.exists({ supplier: supplier._id }) || await PurchaseOrder.exists({ supplier: supplier._id })) {
    throw new ApiError(400, "This supplier is referenced by products or purchase orders and cannot be deleted");
  }
}

export async function assertCustomRoleCanBeDeleted(role) {
  if (role.systemRole) throw new ApiError(400, "System roles cannot be deleted");
  if (await User.exists({ permissionProfile: role._id })) {
    throw new ApiError(400, "Remove this permission profile from linked users before deleting it");
  }
}

export async function assertCustomRoleCanBeUpdated(role) {
  if (role.systemRole) throw new ApiError(400, "Built-in system role records cannot be edited");
}

export function preventHistoricalRecordDelete(label) {
  return async () => {
    throw new ApiError(400, `Use the ${label} status workflow instead of permanently deleting this record`);
  };
}
