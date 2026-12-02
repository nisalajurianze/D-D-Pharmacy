import { describe, it } from "node:test";
import assert from "node:assert";
import crypto from "node:crypto";
import net from "node:net";
import mongoose from "mongoose";
import { Product } from "../src/models/Product.js";
import { adjustStockSchema, filterSensitiveFields } from "../src/controllers/productController.js";
import { uploadPurposes } from "../src/constants/enums.js";
import { receivePurchaseOrderSchema } from "../src/controllers/purchaseOrderController.js";
import { checkoutSchema, guestCheckoutSchema, manualOrderSchema } from "../src/controllers/orderController.js";
import { applyOcrAssistReview, prescriptionSchema, updateOcrAssistSchema } from "../src/controllers/prescriptionController.js";
import { uploadSchema } from "../src/controllers/uploadController.js";
import { BranchInventory } from "../src/models/BranchInventory.js";
import { MedicineSubscription } from "../src/models/MedicineSubscription.js";
import { AdvertisingPost } from "../src/models/AdvertisingPost.js";
import { ContentBlock } from "../src/models/ContentBlock.js";
import { Notification } from "../src/models/Notification.js";
import { Order } from "../src/models/Order.js";
import { PrescriptionRequest } from "../src/models/PrescriptionRequest.js";
import { ComplaintReturn } from "../src/models/ComplaintReturn.js";
import { Supplier } from "../src/models/Supplier.js";
import { User } from "../src/models/User.js";
import { getPagination } from "../src/utils/pagination.js";
import { buildTextSearch } from "../src/utils/search.js";
import { rewritePrivateAssetLinks } from "../src/services/privateAssetAccessService.js";
import { createChatSchema } from "../src/controllers/chatController.js";
import { createMedicineSubscriptionSchema } from "../src/controllers/subscriptionController.js";
import { couponPerformanceMatch } from "../src/controllers/analyticsController.js";
import { assertCourierConfigured, dispatchCourierOrder, refreshCourierOrder } from "../src/services/courierService.js";
import { assertCloudBackupConfigured } from "../src/services/cloudBackupService.js";
import { restoreBackupSchema } from "../src/controllers/backupController.js";
import { createMemoryStore, createRedisStore } from "../src/config/cache.js";
import { env } from "../src/config/env.js";
import { assertFcmConfigured, sendFcmNotification } from "../src/services/fcmService.js";
import { createPaymentGatewaySession } from "../src/services/paymentGatewayService.js";

describe("Workflow regressions", () => {
  it("synchronizes parent product stock from sellable variants", async () => {
    const product = new Product({
      name: "Vitamin C",
      slug: "vitamin-c-packs",
      category: new mongoose.Types.ObjectId(),
      price: 800,
      stockQuantity: 999,
      variants: [
        { label: "30 tablets", sku: "VITC-30", price: 800, stockQuantity: 3 },
        { label: "60 tablets", sku: "VITC-60", price: 1450, stockQuantity: 0 }
      ]
    });

    await product.validate();

    assert.strictEqual(product.stockQuantity, 3);
    assert.strictEqual(product.stockStatus, "Low Stock");
    assert.strictEqual(product.variants[0].stockStatus, "Low Stock");
    assert.strictEqual(product.variants[1].stockStatus, "Out of Stock");
  });

  it("rejects duplicate and self-referencing frequently bought together links", async () => {
    const linkedProduct = new mongoose.Types.ObjectId();
    const category = new mongoose.Types.ObjectId();
    const duplicateLinks = new Product({
      name: "Curated bundle",
      slug: "curated-bundle",
      category,
      price: 800,
      frequentlyBoughtTogether: [linkedProduct, linkedProduct]
    });
    await assert.rejects(duplicateLinks.validate(), /cannot contain duplicates/);

    const selfLink = new Product({
      name: "Self bundle",
      slug: "self-bundle",
      category,
      price: 800
    });
    selfLink.frequentlyBoughtTogether = [selfLink._id];
    await assert.rejects(selfLink.validate(), /cannot link itself/);
  });

  it("does not expose nested variant quantities to public product consumers", () => {
    const result = filterSensitiveFields({
      name: "Vitamin C",
      variants: [{ label: "30 tablets", stockQuantity: 12, stockStatus: "Available" }]
    }, false);

    assert.strictEqual(result.variants[0].stockQuantity, undefined);
    assert.strictEqual(result.variants[0].stockStatus, "Available");
  });

  it("allows secure chat attachment uploads", () => {
    assert.ok(uploadPurposes.includes("chat_attachment"));
  });

  it("keeps native mobile push tokens private and bounded", async () => {
    assert.strictEqual(User.schema.path("nativePushTokens").options.select, false);
    const user = new User({
      name: "Native Push Customer",
      email: "native-push@example.com",
      password: "Customer@12345",
      nativePushTokens: Array.from({ length: 11 }, (_, index) => ({
        token: `android-token-${index}`.padEnd(24, "x"),
        platform: "android"
      }))
    });
    await assert.rejects(user.validate(), /Native push token list cannot contain more than 10 entries/);
  });

  it("keeps optional courier and encrypted-backup adapters fail-closed until configured", () => {
    assert.throws(() => assertCourierConfigured(), /Courier dispatch is not configured/);
    assert.throws(() => assertCloudBackupConfigured(), /Encrypted cloud backup is not configured/);
    assert.throws(() => assertFcmConfigured(), /FCM native push is not configured/);
    assert.strictEqual(restoreBackupSchema.parse({ body: { confirmation: "RESTORE" } }).body.confirmation, "RESTORE");
    assert.throws(() => restoreBackupSchema.parse({ body: { confirmation: "restore" } }), { name: "ZodError" });
  });

  it("uses the mounted public route for payment provider callbacks", async () => {
    const previous = {
      publicKey: env.PAYMENT_GATEWAY_PUBLIC_KEY,
      secretKey: env.PAYMENT_GATEWAY_SECRET_KEY,
      apiPublicUrl: env.API_PUBLIC_URL,
      storeClientUrl: env.STORE_CLIENT_URL
    };

    try {
      env.PAYMENT_GATEWAY_PUBLIC_KEY = "merchant-test";
      env.PAYMENT_GATEWAY_SECRET_KEY = "merchant-secret";
      env.API_PUBLIC_URL = "https://api.pharmacy.test/";
      env.STORE_CLIENT_URL = "https://pharmacy.test/";

      const session = await createPaymentGatewaySession({
        order: {
          _id: "order-id",
          orderNumber: "ORD-1001",
          total: 1250,
          items: [{ name: "Vitamin C" }],
          customerSnapshot: { name: "Test Customer", email: "customer@example.com", phone: "0771234567" },
          delivery: { address: "1 Pharmacy Road", city: "Colombo" }
        },
        customer: null
      });

      assert.strictEqual(session.payHereParams.notify_url, "https://api.pharmacy.test/api/webhooks/payment");
      assert.strictEqual(session.payHereParams.return_url, "https://pharmacy.test/orders/order-id");
    } finally {
      env.PAYMENT_GATEWAY_PUBLIC_KEY = previous.publicKey;
      env.PAYMENT_GATEWAY_SECRET_KEY = previous.secretKey;
      env.API_PUBLIC_URL = previous.apiPublicUrl;
      env.STORE_CLIENT_URL = previous.storeClientUrl;
    }
  });

  it("maps courier dispatch and live-tracking provider snapshots without exposing credentials", async () => {
    const previous = {
      provider: env.COURIER_PROVIDER,
      apiUrl: env.COURIER_API_URL,
      apiKey: env.COURIER_API_KEY,
      fetch: global.fetch
    };
    const calls = [];
    env.COURIER_PROVIDER = "generic";
    env.COURIER_API_URL = "https://courier.example.com";
    env.COURIER_API_KEY = "courier-test-secret";
    global.fetch = async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify(calls.length === 1
        ? { id: "dispatch-1", trackingNumber: "TRACK-1", trackingUrl: "https://courier.example.com/track/1", status: "Dispatched" }
        : { dispatchId: "dispatch-1", trackingNumber: "TRACK-1", trackingUrl: "https://courier.example.com/track/1", status: "In Transit" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    };
    try {
      const order = {
        orderNumber: "RX-COURIER-1",
        fulfillmentMethod: "Delivery",
        status: "Confirmed",
        customerSnapshot: { name: "Delivery Customer", phone: "0771234567" },
        delivery: { address: "Courier address" },
        items: [{ name: "Wellness pack", quantity: 1 }],
        save: async () => {}
      };
      await dispatchCourierOrder(order);
      assert.strictEqual(order.courier.status, "Dispatched");
      assert.strictEqual(order.courier.trackingNumber, "TRACK-1");
      assert.ok(!JSON.stringify(order.courier).includes(env.COURIER_API_KEY));
      await refreshCourierOrder(order);
      assert.strictEqual(order.courier.status, "In Transit");
      assert.strictEqual(order.courier.timeline.length, 2);
      assert.strictEqual(calls[0].options.headers.Authorization, "Bearer courier-test-secret");
    } finally {
      env.COURIER_PROVIDER = previous.provider;
      env.COURIER_API_URL = previous.apiUrl;
      env.COURIER_API_KEY = previous.apiKey;
      global.fetch = previous.fetch;
    }
  });

  it("uses a Redis-compatible cache adapter with safe memory fallback", async () => {
    const redis = await createFakeRedisServer();
    const store = createRedisStore(redis.url, createMemoryStore());
    try {
      await store.set("GET:/api/products?search=vitamin", { success: true, data: ["vitamin"] }, 2_000);
      assert.deepStrictEqual(await store.get("GET:/api/products?search=vitamin"), { success: true, data: ["vitamin"] });
      await store.invalidatePattern("/api/products");
      assert.strictEqual(await store.get("GET:/api/products?search=vitamin"), null);
      assert.ok(redis.commands.some((command) => command[0] === "SCAN"));

      const fallback = createMemoryStore();
      const unavailableStore = createRedisStore("redis://127.0.0.1:1", fallback);
      unavailableStore.set("GET:/api/home", { success: true, data: { title: "Home" } }, 2_000);
      assert.deepStrictEqual(await unavailableStore.get("GET:/api/home"), { success: true, data: { title: "Home" } });
    } finally {
      await redis.close();
    }
  });

  it("sends Android native push snapshots through the FCM HTTP v1 adapter", async () => {
    const previous = {
      projectId: env.FCM_PROJECT_ID,
      clientEmail: env.FCM_CLIENT_EMAIL,
      privateKey: env.FCM_PRIVATE_KEY,
      fetch: global.fetch
    };
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const calls = [];
    env.FCM_PROJECT_ID = "premium-pharmacy-test";
    env.FCM_CLIENT_EMAIL = "firebase-adminsdk@example.iam.gserviceaccount.com";
    env.FCM_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" });
    global.fetch = async (url, options) => {
      calls.push({ url, options });
      if (url === "https://oauth2.googleapis.com/token") {
        return new Response(JSON.stringify({ access_token: "mock-oauth-token", expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response(JSON.stringify({ name: "projects/premium-pharmacy-test/messages/mock" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    };
    try {
      const result = await sendFcmNotification({
        token: "android-device-token",
        title: "Order ready",
        body: "Your pickup request is ready.",
        link: "javascript:alert(1)"
      });
      assert.strictEqual(result.delivered, true);
      assert.strictEqual(calls.length, 2);
      assert.strictEqual(calls[1].url, "https://fcm.googleapis.com/v1/projects/premium-pharmacy-test/messages:send");
      assert.strictEqual(calls[1].options.headers.Authorization, "Bearer mock-oauth-token");
      const payload = JSON.parse(calls[1].options.body);
      assert.strictEqual(payload.message.token, "android-device-token");
      assert.strictEqual(payload.message.data.link, "/");
      assert.ok(!JSON.stringify(payload).includes(env.FCM_PRIVATE_KEY));
    } finally {
      env.FCM_PROJECT_ID = previous.projectId;
      env.FCM_CLIENT_EMAIL = previous.clientEmail;
      env.FCM_PRIVATE_KEY = previous.privateKey;
      global.fetch = previous.fetch;
    }
  });

  it("allows moderated review photo uploads and rejects unknown upload purposes", () => {
    assert.ok(uploadPurposes.includes("review_photo"));
    const parsed = uploadSchema.parse({ body: { purpose: "review_photo", access: "public" } });
    assert.strictEqual(parsed.body.purpose, "review_photo");
    assert.throws(() => uploadSchema.parse({ body: { purpose: "shell_file" } }), { name: "ZodError" });
  });

  it("validates partial purchase-order receiving quantities", () => {
    const parsed = receivePurchaseOrderSchema.parse({
      body: { items: [{ itemId: new mongoose.Types.ObjectId().toString(), quantity: 2 }] }
    });
    assert.strictEqual(parsed.body.items[0].quantity, 2);
  });

  it("rejects empty OCR edits and malformed direct stock adjustments", () => {
    assert.throws(() => updateOcrAssistSchema.parse({ body: {} }), { name: "ZodError" });
    assert.throws(() => adjustStockSchema.parse({ body: { reason: "Missing quantity" } }), { name: "ZodError" });
    assert.throws(() => adjustStockSchema.parse({ body: { changeAmount: 1, unexpected: true } }), { name: "ZodError" });
    assert.strictEqual(adjustStockSchema.parse({ body: { changeAmount: -2, reason: "Stock count correction" } }).body.changeAmount, -2);
  });

  it("preserves omitted OCR extraction fields during partial pharmacist review edits", () => {
    const product = new mongoose.Types.ObjectId();
    const reviewer = new mongoose.Types.ObjectId();
    const processedAt = new Date("2040-01-02T03:04:05.000Z");
    const ocrAssist = {
      status: "Ready for Pharmacist Review",
      extractedText: "Vitamin C 500mg",
      suggestedMatches: [{ product, matchedText: "Vitamin C", confidence: 0.8 }],
      notes: "Initial note"
    };

    applyOcrAssistReview(ocrAssist, { notes: "Reviewed spelling" }, reviewer, processedAt);

    assert.strictEqual(ocrAssist.extractedText, "Vitamin C 500mg");
    assert.strictEqual(ocrAssist.suggestedMatches.length, 1);
    assert.strictEqual(ocrAssist.suggestedMatches[0].confidence, 0.8);
    assert.strictEqual(ocrAssist.notes, "Reviewed spelling");
    assert.strictEqual(ocrAssist.reviewedBy, reviewer);
    assert.strictEqual(ocrAssist.processedAt, processedAt);

    applyOcrAssistReview(ocrAssist, {
      suggestedMatches: [{ product, matchedText: "Vitamin C", confidence: 0 }]
    }, reviewer, processedAt);
    assert.strictEqual(ocrAssist.suggestedMatches[0].confidence, 0);
  });

  it("counts only paid non-cancelled orders in coupon revenue analytics", () => {
    const match = couponPerformanceMatch({ createdAt: { $gte: new Date("2040-01-01") } });
    assert.deepStrictEqual(match.status, { $ne: "Cancelled" });
    assert.strictEqual(match["payment.status"], "Paid");
    assert.deepStrictEqual(match["coupon.code"], { $exists: true, $ne: null });
  });

  it("accepts checkout items with an explicit variant id", () => {
    const branch = new mongoose.Types.ObjectId().toString();
    const parsed = checkoutSchema.parse({
      body: {
        items: [{
          product: new mongoose.Types.ObjectId().toString(),
          variantId: new mongoose.Types.ObjectId().toString(),
          quantity: 1
        }],
        fulfillmentMethod: "Store Pickup",
        branch
      }
    });
    assert.strictEqual(parsed.body.items[0].quantity, 1);
    assert.ok(parsed.body.items[0].variantId);
    assert.strictEqual(parsed.body.branch, branch);
    assert.throws(() => checkoutSchema.parse({
      body: {
        items: [{ product: new mongoose.Types.ObjectId().toString(), quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        branch: "not-an-object-id"
      }
    }), { name: "ZodError" });
  });

  it("rejects customer cash checkout payloads reserved for pharmacy-created orders", () => {
    assert.throws(() => checkoutSchema.parse({
      body: {
        items: [{ product: new mongoose.Types.ObjectId().toString(), quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        paymentMethod: "Cash"
      }
    }), { name: "ZodError" });
  });

  it("requires verified guest contact fields before guest checkout", () => {
    const item = { product: new mongoose.Types.ObjectId().toString(), quantity: 1 };
    const parsed = guestCheckoutSchema.parse({
      body: {
        items: [item],
        fulfillmentMethod: "Store Pickup",
        customerName: "Guest Customer",
        customerEmail: "guest@example.com",
        customerPhone: "0771234567"
      }
    });
    assert.strictEqual(parsed.body.customerEmail, "guest@example.com");
    assert.throws(() => guestCheckoutSchema.parse({
      body: {
        items: [item],
        fulfillmentMethod: "Store Pickup",
        customerName: "Guest Customer",
        customerPhone: "0771234567"
      }
    }), { name: "ZodError" });
  });

  it("prevents manual order creation in terminal statuses", () => {
    const body = {
      items: [{ product: new mongoose.Types.ObjectId().toString(), quantity: 1 }],
      fulfillmentMethod: "Store Pickup"
    };
    assert.strictEqual(manualOrderSchema.parse({ body: { ...body, status: "Confirmed" } }).body.status, "Confirmed");
    assert.throws(() => manualOrderSchema.parse({ body: { ...body, status: "Completed" } }), { name: "ZodError" });
  });

  it("requires database-issued prescription upload references", () => {
    const parsed = prescriptionSchema.parse({
      body: {
        customerName: "Prescription Customer",
        phone: "0771234567",
        uploads: [{ publicId: "premium-pharmacy/prescription/example" }]
      }
    });
    assert.strictEqual(parsed.body.uploads[0].publicId, "premium-pharmacy/prescription/example");
    assert.throws(() => prescriptionSchema.parse({
      body: { customerName: "Prescription Customer", phone: "0771234567", uploads: [] }
    }), { name: "ZodError" });
  });

  it("synchronizes branch inventory status from branch stock quantity", async () => {
    const branchInventory = new BranchInventory({
      branch: new mongoose.Types.ObjectId(),
      product: new mongoose.Types.ObjectId(),
      stockQuantity: 0,
      lowStockThreshold: 4
    });

    await branchInventory.validate();
    assert.strictEqual(branchInventory.stockStatus, "Out of Stock");

    branchInventory.stockQuantity = 3;
    await branchInventory.validate();
    assert.strictEqual(branchInventory.stockStatus, "Low Stock");
  });

  it("keeps recurring medicine requests pending pharmacist review by default", async () => {
    const subscription = new MedicineSubscription({
      customer: new mongoose.Types.ObjectId(),
      items: [{ productName: "Monthly refill request", quantity: 1 }]
    });

    await subscription.validate();
    assert.strictEqual(subscription.status, "Pending Pharmacist Review");
    assert.strictEqual(subscription.items[0].quantity, 1);
  });

  it("rejects recurring-request pack ids that do not belong to a selected product", () => {
    assert.throws(() => createMedicineSubscriptionSchema.parse({
      body: {
        items: [{
          productName: "Monthly pack request",
          variantId: new mongoose.Types.ObjectId().toString()
        }],
        fulfillmentMethod: "Store Pickup"
      }
    }), { name: "ZodError" });
  });

  it("rejects active-content navigation URLs in stored customer-facing records", async () => {
    await assert.rejects(new Notification({
      type: "promotion",
      title: "Unsafe link",
      message: "Unsafe link",
      link: "javascript:alert(1)"
    }).validate());
    await assert.rejects(new ContentBlock({
      key: "unsafe-cta",
      type: "cta",
      cta: { text: "Open", link: "javascript:alert(1)" }
    }).validate());
    await assert.rejects(new ContentBlock({
      key: "unsafe-mixed-cta",
      type: "home_hero",
      data: { foregroundLink: "javascript:alert(1)" }
    }).validate());
    await assert.rejects(new AdvertisingPost({
      title: "Unsafe promotion",
      ctaLink: "javascript:alert(1)"
    }).validate());
    await assert.rejects(new Supplier({
      name: "Unsafe supplier",
      contactLink: "javascript:alert(1)"
    }).validate());
  });

  it("falls back safely for malformed pagination and bounds search payloads", () => {
    assert.deepStrictEqual(getPagination({ page: "not-a-number", limit: "-4" }), { page: 1, limit: 12, skip: 0 });
    assert.deepStrictEqual(getPagination({ page: "3", limit: "5000" }), { page: 3, limit: 100, skip: 200 });
    const search = buildTextSearch("x".repeat(500), ["name"], true);
    assert.strictEqual(search.$text.$search.length, 160);
  });

  it("replaces private Cloudinary delivery URLs with expiring API proxy links", () => {
    const rewritten = rewritePrivateAssetLinks({
      data: {
        access: "private",
        publicId: "premium-pharmacy/prescription/private-example",
        url: "https://res.cloudinary.com/example/authenticated/private-example.png",
        secureUrl: "https://res.cloudinary.com/example/authenticated/private-example.png"
      }
    });
    assert.match(rewritten.data.url, /\/api\/uploads\/private\/premium-pharmacy%2Fprescription%2Fprivate-example\?expires=\d+&token=/);
    assert.ok(!rewritten.data.url.includes("res.cloudinary.com"));
    assert.strictEqual(rewritten.data.secureUrl, rewritten.data.url);
  });

  it("rejects malformed and over-broad chat creation payloads", () => {
    assert.throws(() => createChatSchema.parse({
      body: { customer: "not-an-object-id", message: "Hello" }
    }), { name: "ZodError" });
    assert.throws(() => createChatSchema.parse({
      body: { message: "Hello", isAdmin: true }
    }), { name: "ZodError" });
  });

  it("accepts prescriptionRequest linkage in checkout and guest checkout schemas", () => {
    const rxId = new mongoose.Types.ObjectId().toString();
    const prodId = new mongoose.Types.ObjectId().toString();
    const authParsed = checkoutSchema.parse({
      body: {
        items: [{ product: prodId, quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        paymentMethod: "Store Pickup",
        prescriptionRequest: rxId
      }
    });
    assert.strictEqual(authParsed.body.prescriptionRequest, rxId);

    const guestParsed = guestCheckoutSchema.parse({
      body: {
        customerName: "Guest User",
        customerEmail: "guest@example.com",
        customerPhone: "0771234567",
        items: [{ product: prodId, quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        paymentMethod: "Store Pickup",
        prescriptionRequest: rxId
      }
    });
    assert.strictEqual(guestParsed.body.prescriptionRequest, rxId);
  });

  it("validates updated model schemas for OCR status, payment reference, and complaint adminReply", async () => {
    const rx = new PrescriptionRequest({
      customerName: "Patient",
      phone: "0771234567",
      ocrAssist: { status: "Ready for Pharmacist Review", processedAt: new Date() }
    });
    await rx.validate();

    const order = new Order({
      orderNumber: "ORD-SCHEMA-1",
      customerSnapshot: { name: "Patient", email: "p@example.com", phone: "0771234567" },
      fulfillmentMethod: "Store Pickup",
      payment: { method: "Payment Gateway", status: "Paid", reference: "320025999" },
      items: [{ product: new mongoose.Types.ObjectId(), name: "Med", price: 100, quantity: 1 }],
      subtotal: 100,
      total: 100
    });
    await order.validate();
    assert.strictEqual(order.payment.reference, "320025999");

    const complaint = new ComplaintReturn({
      order: new mongoose.Types.ObjectId(),
      type: "Complaint",
      reason: "Delayed",
      adminReply: "Refund approved"
    });
    await complaint.validate();
    assert.strictEqual(complaint.adminReply, "Refund approved");
  });
});

async function createFakeRedisServer() {
  const values = new Map();
  const commands = [];
  const sockets = new Set();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    let buffer = Buffer.alloc(0);
    socket.on("close", () => sockets.delete(socket));
    socket.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (true) {
        const parsed = parseRedisCommand(buffer);
        if (!parsed) return;
        buffer = buffer.subarray(parsed.offset);
        const args = parsed.value.map(String);
        commands.push(args);
        socket.write(handleFakeRedisCommand(values, args));
      }
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    url: `redis://127.0.0.1:${port}`,
    commands,
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => server.close(resolve));
    }
  };
}

function parseRedisCommand(buffer) {
  if (!buffer.length || buffer[0] !== 42) return null;
  const lineEnd = buffer.indexOf("\r\n", 1);
  if (lineEnd === -1) return null;
  const count = Number(buffer.toString("utf8", 1, lineEnd));
  const values = [];
  let offset = lineEnd + 2;
  for (let index = 0; index < count; index += 1) {
    if (buffer[offset] !== 36) return null;
    const lengthEnd = buffer.indexOf("\r\n", offset + 1);
    if (lengthEnd === -1) return null;
    const length = Number(buffer.toString("utf8", offset + 1, lengthEnd));
    const start = lengthEnd + 2;
    const end = start + length;
    if (buffer.length < end + 2) return null;
    values.push(buffer.toString("utf8", start, end));
    offset = end + 2;
  }
  return { value: values, offset };
}

function handleFakeRedisCommand(values, args) {
  const command = args[0]?.toUpperCase();
  if (command === "AUTH" || command === "SELECT") return redisSimple("OK");
  if (command === "GET") return redisBulk(values.get(args[1]) || null);
  if (command === "SET") {
    values.set(args[1], args[2]);
    return redisSimple("OK");
  }
  if (command === "SCAN") {
    const matchIndex = args.findIndex((arg) => arg.toUpperCase() === "MATCH");
    const pattern = matchIndex >= 0 ? args[matchIndex + 1] : "*";
    return redisArray(["0", [...values.keys()].filter((key) => matchesRedisPattern(pattern, key))]);
  }
  if (command === "DEL") {
    let deleted = 0;
    for (const key of args.slice(1)) {
      if (values.delete(key)) deleted += 1;
    }
    return redisInteger(deleted);
  }
  return redisSimple("OK");
}

function matchesRedisPattern(pattern, key) {
  const regex = new RegExp(`^${pattern.split("*").map(escapeRegex).join(".*")}$`);
  return regex.test(key);
}

function escapeRegex(value) {
  return value.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
}

function redisSimple(value) {
  return Buffer.from(`+${value}\r\n`);
}

function redisInteger(value) {
  return Buffer.from(`:${value}\r\n`);
}

function redisBulk(value) {
  if (value === null || value === undefined) return Buffer.from("$-1\r\n");
  const body = Buffer.from(String(value));
  return Buffer.concat([Buffer.from(`$${body.length}\r\n`), body, Buffer.from("\r\n")]);
}

function redisArray(items) {
  return Buffer.concat([
    Buffer.from(`*${items.length}\r\n`),
    ...items.map((item) => (Array.isArray(item) ? redisArray(item) : redisBulk(item)))
  ]);
}
