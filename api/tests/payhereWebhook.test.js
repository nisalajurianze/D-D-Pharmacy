import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import crypto from "node:crypto";
import request from "supertest";
import { app } from "../src/app.js";
import { Order } from "../src/models/Order.js";
import { env } from "../src/config/env.js";

describe("PayHere Native Webhook Integration", () => {
  let originalSecret;

  beforeEach(() => {
    originalSecret = env.PAYMENT_GATEWAY_SECRET_KEY;
    env.PAYMENT_GATEWAY_SECRET_KEY = "test_merchant_secret_12345";
  });

  afterEach(() => {
    env.PAYMENT_GATEWAY_SECRET_KEY = originalSecret;
  });

  it("returns 503 when payment gateway secret is unconfigured", async () => {
    env.PAYMENT_GATEWAY_SECRET_KEY = "";
    const origWebhookSecret = env.PAYMENT_GATEWAY_WEBHOOK_SECRET;
    env.PAYMENT_GATEWAY_WEBHOOK_SECRET = "";

    try {
      const res = await request(app)
        .post("/api/webhooks/payment")
        .send({
          merchant_id: "123456",
          order_id: "ORD-TEST-9999",
          payhere_amount: "1500.00",
          payhere_currency: "LKR",
          status_code: "2",
          md5sig: "INVALID_SIG"
        });

      assert.strictEqual(res.status, 503);
      assert.strictEqual(res.body.success, false);
      assert.match(res.body.message, /not configured/i);
    } finally {
      env.PAYMENT_GATEWAY_WEBHOOK_SECRET = origWebhookSecret;
    }
  });

  it("rejects unauthorized webhook payloads with invalid md5 signature", async () => {
    const res = await request(app)
      .post("/api/webhooks/payment")
      .send({
        merchant_id: "123456",
        order_id: "ORD-TEST-9999",
        payhere_amount: "1500.00",
        payhere_currency: "LKR",
        status_code: "2",
        md5sig: "INVALID_SIGNATURE_HASH"
      });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.message, /signature/i);
  });

  it("verifies PayHere signature, updates order to Paid, and activates verified invoice", async () => {
    const secret = env.PAYMENT_GATEWAY_SECRET_KEY;
    const testOrder = {
      orderNumber: `ORD-TEST-${Date.now()}`,
      status: "Pending",
      payment: {
        method: "Payment Gateway",
        status: "Processing",
        gatewaySessionId: "pg_test_123"
      },
      total: 2500,
      verifiedInvoice: { available: false },
      statusTimeline: [],
      save: async function() {
        return this;
      }
    };

    const origFindOne = Order.findOne;
    Order.findOne = async () => testOrder;

    try {
      const merchantId = "1200300";
      const orderId = testOrder.orderNumber;
      const amountStr = "2500.00";
      const currency = "LKR";
      const statusCode = "2";

      const hashedSecret = crypto.createHash("md5").update(secret).digest("hex").toUpperCase();
      const hashString = `${merchantId}${orderId}${amountStr}${currency}${statusCode}${hashedSecret}`;
      const md5sig = crypto.createHash("md5").update(hashString).digest("hex").toUpperCase();

      const res = await request(app)
        .post("/api/webhooks/payment")
        .send({
          merchant_id: merchantId,
          order_id: orderId,
          payhere_amount: amountStr,
          payhere_currency: currency,
          status_code: statusCode,
          payment_id: "320025999",
          method: "VISA",
          md5sig
        });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(testOrder.payment.status, "Paid");
      assert.strictEqual(testOrder.verifiedInvoice.available, true);
      assert.strictEqual(testOrder.payment.reference, "320025999");
      assert.ok(testOrder.statusTimeline.some((t) => t.note.includes("PayHere confirmed payment")));
    } finally {
      Order.findOne = origFindOne;
    }
  });

  it("rejects PayHere webhooks when amount or payment method mismatches the order", async () => {
    const secret = env.PAYMENT_GATEWAY_SECRET_KEY;
    const testOrder = {
      orderNumber: `ORD-MISMATCH-${Date.now()}`,
      status: "Pending",
      payment: { method: "Payment Gateway", status: "Processing" },
      total: 2500,
      verifiedInvoice: { available: false },
      statusTimeline: [],
      save: async function () { return this; }
    };

    const origFindOne = Order.findOne;
    Order.findOne = async () => testOrder;

    try {
      const merchantId = "1200300";
      const orderId = testOrder.orderNumber;
      const amountStr = "100.00"; // Tampered lower amount
      const currency = "LKR";
      const statusCode = "2";
      const hashedSecret = crypto.createHash("md5").update(secret).digest("hex").toUpperCase();
      const md5sig = crypto.createHash("md5").update(`${merchantId}${orderId}${amountStr}${currency}${statusCode}${hashedSecret}`).digest("hex").toUpperCase();

      const res = await request(app)
        .post("/api/webhooks/payment")
        .send({
          merchant_id: merchantId,
          order_id: orderId,
          payhere_amount: amountStr,
          payhere_currency: currency,
          status_code: statusCode,
          md5sig
        });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(testOrder.payment.status, "Processing");
    } finally {
      Order.findOne = origFindOne;
    }
  });
});
