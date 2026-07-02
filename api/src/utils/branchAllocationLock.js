import { Product } from "../models/Product.js";
import { ApiError } from "./ApiError.js";
import { usesProductionTransactions } from "./mongoTransaction.js";

export async function lockBranchAllocationProduct(productId) {
  if (!usesProductionTransactions()) return;

  const result = await Product.updateOne(
    { _id: productId },
    { $inc: { branchAllocationVersion: 1 } }
  );
  if (!result.matchedCount) throw new ApiError(404, "Product not found");
}
