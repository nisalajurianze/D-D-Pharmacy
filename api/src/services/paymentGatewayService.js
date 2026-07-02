import crypto from "node:crypto";
import { env } from "../config/env.js";

export async function createPaymentGatewaySession({ order, customer }) {
  const sessionId = `pg_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;

  if (!env.PAYMENT_GATEWAY_SECRET_KEY) {
    return {
      provider: "manual",
      sessionId,
      checkoutUrl: null,
      status: "configuration_required",
      message: "Payment gateway credentials are not configured. Keep this order in Processing and collect payment through bank transfer or store pickup."
    };
  }

  return {
    provider: "hosted_gateway",
    sessionId,
    checkoutUrl: null,
    status: "sdk_required",
    message: "Gateway secrets are configured. Connect the selected provider SDK here and return its hosted checkout URL.",
    metadata: {
      orderNumber: order.orderNumber,
      customerEmail: customer?.email || order.customerSnapshot?.email,
      amount: order.total,
      currency: "LKR"
    }
  };
}
