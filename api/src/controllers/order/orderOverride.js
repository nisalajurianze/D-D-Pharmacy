import { Order } from "../../models/Order.js";
import { PharmacistOverrideLog } from "../../models/PharmacistOverrideLog.js";
import { ApiError } from "../../utils/ApiError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/**
 * Controller to record a pharmacist override audit log for a restricted drug or quantity bypass.
 */
export const recordPharmacistOverride = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { overriddenRule, overrideReason, productId } = req.validated.body;

  const order = await Order.findById(id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  const hasOrderItem = (order.items || []).some((item) => String(item.product) === String(productId));
  if (!hasOrderItem) {
    throw new ApiError(400, "Override product must be present on the order");
  }

  // Create immutable audit log record
  const log = new PharmacistOverrideLog({
    pharmacist: req.user._id,
    order: order._id,
    product: productId,
    overriddenRule,
    overrideReason
  });

  await log.save();

  order.pharmacistOverrideLogged = true;
  order.statusTimeline.push({
    status: order.status,
    note: `Pharmacist override logged (${overriddenRule})`,
    changedBy: req.user._id
  });
  await order.save();

  res.json({
    success: true,
    message: "Pharmacist override logged successfully and recorded as immutable audit entry.",
    data: log
  });
});
