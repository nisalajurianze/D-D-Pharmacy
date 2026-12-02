import crypto from "node:crypto";
import { env } from "../config/env.js";

export function generatePayHereHash(merchantId, orderId, amount, currency, merchantSecret) {
  const hashedSecret = crypto.createHash("md5").update(merchantSecret).digest("hex").toUpperCase();
  const formattedAmount = Number(amount).toFixed(2);
  const hashString = merchantId + orderId + formattedAmount + currency + hashedSecret;
  return crypto.createHash("md5").update(hashString).digest("hex").toUpperCase();
}

export async function createPaymentGatewaySession({ order, customer }) {
  const sessionId = `pg_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;

  if (!env.PAYMENT_GATEWAY_SECRET_KEY || !env.PAYMENT_GATEWAY_PUBLIC_KEY) {
    return {
      provider: "manual",
      sessionId,
      checkoutUrl: null,
      status: "configuration_required",
      message: "Payment gateway credentials are not configured. Keep this order in Processing and collect payment through bank transfer or store pickup."
    };
  }

  const merchantId = env.PAYMENT_GATEWAY_PUBLIC_KEY;
  const merchantSecret = env.PAYMENT_GATEWAY_SECRET_KEY;
  const amountStr = Number(order.total).toFixed(2);
  const currency = "LKR";
  const hash = generatePayHereHash(merchantId, order.orderNumber, order.total, currency, merchantSecret);

  const baseUrl = (env.STORE_CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
  const apiBaseUrl = (env.API_PUBLIC_URL || "http://localhost:5000").replace(/\/+$/, "");

  return {
    provider: "payhere",
    sessionId,
    status: "ready",
    payHereParams: {
      merchant_id: merchantId,
      return_url: `${baseUrl}/orders/${order._id}`,
      cancel_url: `${baseUrl}/checkout`,
      notify_url: `${apiBaseUrl}/api/webhooks/payment`,
      order_id: order.orderNumber,
      items: order.items?.map((i) => i.name).join(", ").slice(0, 200) || "Pharmacy Order",
      currency,
      amount: amountStr,
      first_name: customer?.name?.split(" ")[0] || order.customerSnapshot?.name || "Customer",
      last_name: customer?.name?.split(" ").slice(1).join(" ") || "",
      email: customer?.email || order.customerSnapshot?.email || "",
      phone: customer?.phone || order.customerSnapshot?.phone || "",
      address: order.delivery?.address || "Store Pickup",
      city: order.delivery?.city || "Colombo",
      country: "Sri Lanka",
      hash
    },
    metadata: {
      orderNumber: order.orderNumber,
      customerEmail: customer?.email || order.customerSnapshot?.email,
      amount: order.total,
      currency: "LKR"
    }
  };
}

