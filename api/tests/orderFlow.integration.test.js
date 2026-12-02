import { after, before, describe, it } from "node:test";
import assert from "node:assert";
import crypto from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";

let mongod;
let mongoose;
let request;
let app;
let AdvertisingPost;
let Branch;
let BranchInventory;
let Category;
let ComplaintReturn;
let ContentBlock;
let Coupon;
let HealthTip;
let MedicineSubscription;
let Order;
let Notification;
let Product;
let PurchaseOrder;
let Review;
let ScheduledJobRun;
let StockMovement;
let Supplier;
let UploadAsset;
let UploadPolicy;
let User;
let env;
let uploadToCloudinary;
let runDailyRevenueSummary;
let signAccessToken;
let PERMISSIONS;

before(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.NODE_ENV = "test";
  process.env.MONGODB_URI = mongod.getUri("pharmacy-order-flow");
  process.env.JWT_SECRET = "test-jwt-secret-".padEnd(80, "x");
  process.env.STORE_CLIENT_URL = "http://localhost:5173";
  process.env.ADMIN_CLIENT_URL = "http://localhost:5174";
  process.env.CLOUDINARY_CLOUD_NAME = "test";
  process.env.CLOUDINARY_API_KEY = "test";
  process.env.CLOUDINARY_API_SECRET = "test";
  process.env.RESEND_API_KEY = "test";
  process.env.PAYMENT_GATEWAY_WEBHOOK_SECRET = "";

  mongoose = (await import("mongoose")).default;
  request = (await import("supertest")).default;
  ({ app } = await import("../src/app.js"));
  ({ AdvertisingPost } = await import("../src/models/AdvertisingPost.js"));
  ({ Branch } = await import("../src/models/Branch.js"));
  ({ BranchInventory } = await import("../src/models/BranchInventory.js"));
  ({ Category } = await import("../src/models/Category.js"));
  ({ ComplaintReturn } = await import("../src/models/ComplaintReturn.js"));
  ({ ContentBlock } = await import("../src/models/ContentBlock.js"));
  ({ Coupon } = await import("../src/models/Coupon.js"));
  ({ HealthTip } = await import("../src/models/HealthTip.js"));
  ({ MedicineSubscription } = await import("../src/models/MedicineSubscription.js"));
  ({ Order } = await import("../src/models/Order.js"));
  ({ Notification } = await import("../src/models/Notification.js"));
  ({ Product } = await import("../src/models/Product.js"));
  ({ PurchaseOrder } = await import("../src/models/PurchaseOrder.js"));
  ({ Review } = await import("../src/models/Review.js"));
  ({ ScheduledJobRun } = await import("../src/models/ScheduledJobRun.js"));
  ({ StockMovement } = await import("../src/models/StockMovement.js"));
  ({ Supplier } = await import("../src/models/Supplier.js"));
  ({ UploadAsset } = await import("../src/models/UploadAsset.js"));
  ({ UploadPolicy } = await import("../src/models/Settings.js"));
  ({ User } = await import("../src/models/User.js"));
  ({ env } = await import("../src/config/env.js"));
  ({ uploadToCloudinary } = await import("../src/services/uploadService.js"));
  ({ runDailyRevenueSummary } = await import("../src/services/scheduledJobsService.js"));
  ({ signAccessToken } = await import("../src/middleware/auth.js"));
  ({ PERMISSIONS } = await import("../src/constants/permissions.js"));

  await mongoose.connect(process.env.MONGODB_URI);
});

after(async () => {
  await mongoose?.disconnect();
  await mongod?.stop();
});

describe("Order flow integration", () => {
  it("deduplicates scheduled revenue summaries and excludes cancelled paid orders", async () => {
    const now = new Date("2040-02-03T18:00:00.000Z");
    await Order.create([
      {
        orderNumber: "RX-SCHEDULED-PAID",
        fulfillmentMethod: "Store Pickup",
        subtotal: 125,
        total: 125,
        status: "Completed",
        payment: { method: "Bank Transfer", status: "Paid" },
        createdAt: new Date("2040-02-03T10:00:00.000Z")
      },
      {
        orderNumber: "RX-SCHEDULED-CANCELLED",
        fulfillmentMethod: "Store Pickup",
        subtotal: 999,
        total: 999,
        status: "Cancelled",
        payment: { method: "Bank Transfer", status: "Paid" },
        createdAt: new Date("2040-02-03T11:00:00.000Z")
      }
    ]);

    await Promise.all([
      runDailyRevenueSummary(now),
      runDailyRevenueSummary(now)
    ]);

    const summaries = await Notification.find({ type: "daily_revenue_summary" });
    assert.strictEqual(summaries.length, 1);
    assert.match(summaries[0].message, /Today: 1 paid order\(s\), Rs\. 125\./);
    assert.ok(await ScheduledJobRun.exists({
      _id: "daily_revenue_summary:2040-02-03",
      completedAt: { $exists: true }
    }));
    await Promise.all([
      Order.deleteMany({ orderNumber: /^RX-SCHEDULED-/ }),
      Notification.deleteMany({ type: "daily_revenue_summary" }),
      ScheduledJobRun.deleteOne({ _id: "daily_revenue_summary:2040-02-03" })
    ]);
  });

  it("gates customer phone OTP login behind configured SMS delivery", async () => {
    const customer = await User.create({
      name: "Phone OTP Customer",
      email: "phone-otp@example.com",
      phone: "+94771234567",
      password: "Customer@12345",
      role: "Customer",
      status: "Active"
    });

    const disabled = await request(app)
      .post("/api/auth/phone-otp/request")
      .send({ phone: customer.phone });
    assert.strictEqual(disabled.status, 503);

    const previous = {
      provider: env.SMS_PROVIDER,
      from: env.SMS_FROM,
      sid: env.TWILIO_ACCOUNT_SID,
      token: env.TWILIO_AUTH_TOKEN,
      fetch: global.fetch
    };
    const sentMessages = [];
    env.SMS_PROVIDER = "twilio";
    env.SMS_FROM = "+15550000001";
    env.TWILIO_ACCOUNT_SID = "AC00000000000000000000000000000000";
    env.TWILIO_AUTH_TOKEN = "twilio-secret";
    global.fetch = async (url, options) => {
      sentMessages.push({ url, body: options.body.toString() });
      return new Response(JSON.stringify({ sid: "SM00000000000000000000000000000000" }), {
        status: 201,
        headers: { "Content-Type": "application/json" }
      });
    };

    try {
      const requested = await request(app)
        .post("/api/auth/phone-otp/request")
        .send({ phone: "+94 77 123 4567" });
      assert.strictEqual(requested.status, 200);
      assert.strictEqual(sentMessages.length, 1);
      const smsBody = new URLSearchParams(sentMessages[0].body).get("Body");
      const code = smsBody.match(/\b\d{6}\b/)?.[0];
      assert.ok(code);

      const wrongCode = code === "000000" ? "111111" : "000000";
      const rejected = await request(app)
        .post("/api/auth/phone-otp/verify")
        .send({ phone: customer.phone, code: wrongCode });
      assert.strictEqual(rejected.status, 401);

      const verified = await request(app)
        .post("/api/auth/phone-otp/verify")
        .send({ phone: customer.phone, code });
      assert.strictEqual(verified.status, 200);
      assert.strictEqual(verified.body.data.user.email, customer.email);
      assert.match(verified.headers["set-cookie"].join(";"), /refreshToken=/);

      const saved = await User.findById(customer._id).select("+phoneLoginOtpHash +phoneLoginOtpExpiresAt");
      assert.strictEqual(saved.phoneLoginOtpHash, undefined);
      assert.strictEqual(saved.phoneLoginOtpExpiresAt, undefined);
    } finally {
      env.SMS_PROVIDER = previous.provider;
      env.SMS_FROM = previous.from;
      env.TWILIO_ACCOUNT_SID = previous.sid;
      env.TWILIO_AUTH_TOKEN = previous.token;
      global.fetch = previous.fetch;
      await User.deleteOne({ _id: customer._id });
    }
  });

  it("reserves inventory and enforces upload and webhook boundaries", async () => {
    const category = await Category.create({ name: "Wellness", slug: "wellness" });
    const product = await Product.create({
      name: "Integration Vitamins",
      slug: "integration-vitamins",
      sku: "INT-VIT-1",
      category: category._id,
      price: 100,
      stockQuantity: 10,
      lowStockThreshold: 2,
      isVisible: true
    });
    const [admin, customer, secondCustomer, delegatedUserManager] = await User.create([
      {
        name: "Integration Admin",
        email: "integration-admin@example.com",
        password: "Admin@12345",
        role: "Super Admin"
      },
      {
        name: "Integration Customer",
        email: "integration-customer@example.com",
        phone: "0771234567",
        password: "Customer@12345",
        role: "Customer",
        emailVerifiedAt: new Date()
      },
      {
        name: "Second Integration Customer",
        email: "integration-second-customer@example.com",
        phone: "0779876543",
        password: "Customer@12345",
        role: "Customer",
        emailVerifiedAt: new Date()
      },
      {
        name: "Delegated User Manager",
        email: "delegated-user-manager@example.com",
        phone: "0775555555",
        password: "Admin@12345",
        role: "Admin",
        permissions: ["manage_users"]
      }
    ]);
    await Coupon.create({
      code: "OPEN10",
      discountType: "percentage",
      discountValue: 10,
      minimumOrderAmount: 0,
      usageLimit: 2
    });
    await Coupon.create({
      code: "MINIMUM",
      discountType: "fixed",
      discountValue: 10,
      minimumOrderAmount: 9999
    });

    const missingAddress = await request(app)
      .post("/api/orders/guest-checkout")
      .send({
        items: [{ product: product._id.toString(), quantity: 1 }],
        fulfillmentMethod: "Delivery",
        customerName: "Guest Customer",
        customerEmail: "guest@example.com",
        customerPhone: "0770000000"
      });
    assert.strictEqual(missingAddress.status, 400);

    const invalidCoupon = await request(app)
      .post("/api/orders/guest-checkout")
      .send({
        items: [{ product: product._id.toString(), quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        couponCode: "MINIMUM",
        customerName: "Guest Customer",
        customerEmail: "guest@example.com",
        customerPhone: "0770000000"
      });
    assert.strictEqual(invalidCoupon.status, 400);

    const guestOrder = await request(app)
      .post("/api/orders/guest-checkout")
      .send({
        items: [{ product: product._id.toString(), quantity: 2 }],
        fulfillmentMethod: "Store Pickup",
        couponCode: " open10 ",
        customerName: "Guest Customer",
        customerEmail: "guest@example.com",
        customerPhone: "0770000000"
      });
    assert.strictEqual(guestOrder.status, 201);
    assert.strictEqual(guestOrder.body.data.total, 180);
    assert.strictEqual((await Product.findById(product._id)).stockQuantity, 8);

    const adminAgent = request.agent(app);
    const adminLogin = await adminAgent.post("/api/auth/login").send({
      email: admin.email,
      password: "Admin@12345"
    });
    assert.strictEqual(adminLogin.status, 200);
    const courierGuardOrder = await Order.create({
      orderNumber: "RX-COURIER-GUARD",
      fulfillmentMethod: "Delivery",
      delivery: { address: "Courier guard address" },
      subtotal: 0,
      total: 0,
      status: "Confirmed"
    });
    assert.strictEqual((await adminAgent.post(`/api/orders/${courierGuardOrder._id}/courier/dispatch`).send({})).status, 503);
    await courierGuardOrder.deleteOne();
    const manualOrder = await adminAgent
      .post("/api/orders/manual")
      .send({
        items: [{ product: product._id.toString(), quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        customerName: "Counter Customer",
        customerPhone: "0771111111"
      });
    assert.strictEqual(manualOrder.status, 201);
    assert.strictEqual((await Product.findById(product._id)).stockQuantity, 7);
    const rejectedAuthInternalMutation = await adminAgent
      .patch(`/api/admin/users/${customer._id}`)
      .send({ twoFactorEnabled: true });
    assert.strictEqual(rejectedAuthInternalMutation.status, 400);
    assert.strictEqual((await User.findById(customer._id)).twoFactorEnabled, false);
    assert.strictEqual((await adminAgent.delete(`/api/admin/users/${secondCustomer._id}`)).status, 404);
    const listedUsers = await adminAgent.get("/api/admin/users");
    assert.strictEqual(listedUsers.status, 200);
    const listedCustomer = listedUsers.body.data.docs.find((user) => user._id === customer._id.toString());
    assert.ok(listedCustomer);
    assert.strictEqual(listedCustomer.addresses, undefined);
    assert.strictEqual(listedCustomer.healthProfile, undefined);
    const delegatedManagerAgent = request.agent(app);
    assert.strictEqual((await delegatedManagerAgent.post("/api/auth/login").send({
      email: delegatedUserManager.email,
      password: "Admin@12345"
    })).status, 200);
    assert.strictEqual((await delegatedManagerAgent
      .patch(`/api/admin/users/${delegatedUserManager._id}`)
      .send({ role: "Super Admin" })).status, 403);
    assert.strictEqual((await delegatedManagerAgent
      .patch(`/api/admin/users/${customer._id}`)
      .send({ permissions: ["manage_users"] })).status, 403);
    assert.strictEqual((await delegatedManagerAgent
      .patch(`/api/admin/users/${admin._id}/status`)
      .send({ status: "Suspended" })).status, 403);
    assert.strictEqual((await delegatedManagerAgent
      .post(`/api/admin/users/${admin._id}/send-password-reset`)
      .send({})).status, 403);
    assert.strictEqual((await delegatedManagerAgent
      .patch(`/api/admin/users/${secondCustomer._id}/status`)
      .send({ status: "Suspended", role: "Admin" })).status, 400);
    assert.strictEqual((await delegatedManagerAgent
      .patch(`/api/admin/users/${secondCustomer._id}/status`)
      .send({ status: "Suspended" })).status, 200);
    assert.strictEqual((await delegatedManagerAgent
      .patch(`/api/admin/users/${secondCustomer._id}/status`)
      .send({ status: "Active" })).status, 200);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/users/${admin._id}/status`)
      .send({ status: "Suspended" })).status, 400);
    const profileManagedAdmin = await User.create({
      name: "Profile Managed Admin",
      email: "profile-managed-admin@example.com",
      password: "Admin@12345",
      role: "Admin"
    });
    const createdPermissionProfile = await adminAgent
      .post("/api/admin/roles")
      .send({
        name: "User Support Manager",
        description: "Delegated customer account support",
        permissions: ["manage_users"],
        status: "Active"
      });
    assert.strictEqual(createdPermissionProfile.status, 201);
    const permissionProfileId = createdPermissionProfile.body.data._id;
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/users/${profileManagedAdmin._id}`)
      .send({ permissionProfile: permissionProfileId })).status, 200);
    const profileManagedAgent = request.agent(app);
    assert.strictEqual((await profileManagedAgent.post("/api/auth/login").send({
      email: profileManagedAdmin.email,
      password: "Admin@12345"
    })).status, 200);
    assert.strictEqual((await profileManagedAgent.get("/api/admin/users")).status, 200);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/roles/${permissionProfileId}`)
      .send({ permissions: [] })).status, 200);
    assert.strictEqual((await profileManagedAgent.get("/api/admin/users")).status, 403);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/roles/${permissionProfileId}`)
      .send({ permissions: ["manage_users"] })).status, 200);
    assert.strictEqual((await profileManagedAgent.get("/api/admin/users")).status, 200);
    assert.strictEqual((await adminAgent.delete(`/api/admin/roles/${permissionProfileId}`)).status, 400);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/users/${profileManagedAdmin._id}`)
      .send({ permissionProfile: "" })).status, 200);
    assert.strictEqual((await adminAgent.delete(`/api/admin/roles/${permissionProfileId}`)).status, 200);
    const paymentMutation = await adminAgent
      .patch(`/api/admin/payments/${manualOrder.body.data._id}`)
      .send({ total: 0 });
    assert.strictEqual(paymentMutation.status, 404);
    const missingReceiptApproval = await adminAgent
      .patch(`/api/orders/${manualOrder.body.data._id}/verify-payment`)
      .send({ status: "Approved" });
    assert.strictEqual(missingReceiptApproval.status, 400);
    assert.strictEqual((await adminAgent.patch(`/api/orders/${manualOrder.body.data._id}/status`).send({ status: "Confirmed" })).status, 200);
    assert.strictEqual((await adminAgent.patch(`/api/orders/${manualOrder.body.data._id}/status`).send({ status: "Ready for Pickup" })).status, 200);
    assert.strictEqual((await adminAgent.patch(`/api/orders/${manualOrder.body.data._id}/status`).send({ status: "Completed" })).status, 200);
    assert.strictEqual((await adminAgent.patch(`/api/orders/${manualOrder.body.data._id}/status`).send({ status: "Confirmed" })).status, 400);
    const auditMutation = await adminAgent
      .patch(`/api/admin/audit-logs/${new mongoose.Types.ObjectId()}`)
      .send({ actionType: "tampered" });
    assert.strictEqual(auditMutation.status, 404);
    for (const path of ["inventory/stock-movements", "chats", "uploads", "medicine-subscriptions"]) {
      const rawMutation = await adminAgent
        .patch(`/api/admin/${path}/${new mongoose.Types.ObjectId()}`)
        .send({ status: "tampered" });
      assert.strictEqual(rawMutation.status, 404);
    }
    const adminPasswordReset = await adminAgent
      .post(`/api/admin/users/${customer._id}/send-password-reset`)
      .send({});
    assert.strictEqual(adminPasswordReset.status, 200);
    const resetCustomer = await User.findById(customer._id).select("+passwordResetTokenHash +passwordResetExpiresAt");
    assert.ok(resetCustomer.passwordResetTokenHash);
    assert.ok(resetCustomer.passwordResetExpiresAt > new Date());
    const privateResetNotification = await Notification.findOne({ recipient: customer._id, type: "password_reset" });
    assert.ok(privateResetNotification);
    assert.strictEqual(privateResetNotification.audience, undefined);
    const rejectedPrivateScopeRewrite = await adminAgent
      .patch(`/api/admin/notifications/${privateResetNotification._id}`)
      .send({ audience: "Customer" });
    assert.strictEqual(rejectedPrivateScopeRewrite.status, 400);
    const rejectedMissingRecipient = await adminAgent
      .post("/api/admin/notifications")
      .send({
        recipient: new mongoose.Types.ObjectId().toString(),
        title: "Missing recipient",
        message: "This notification should not be stored."
      });
    assert.strictEqual(rejectedMissingRecipient.status, 400);
    const secondCustomerAgent = request.agent(app);
    assert.strictEqual((await secondCustomerAgent.post("/api/auth/login").send({
      email: secondCustomer.email,
      password: "Customer@12345"
    })).status, 200);
    const secondCustomerNotifications = await secondCustomerAgent.get("/api/customer/notifications");
    assert.strictEqual(secondCustomerNotifications.status, 200);
    assert.ok(!secondCustomerNotifications.body.data.docs.some((notification) => notification.type === "password_reset"));
    const unsafeBranchLink = await adminAgent
      .put("/api/admin/settings/branch")
      .send({ socialLinks: { facebook: "javascript:alert(1)" } });
    assert.strictEqual(unsafeBranchLink.status, 400);

    const customerAgent = request.agent(app);
    const customerLogin = await customerAgent.post("/api/auth/login").send({
      email: customer.email,
      password: "Customer@12345"
    });
    assert.strictEqual(customerLogin.status, 200);
    const sharedAudienceNotification = await Notification.create({
      audience: "Customer",
      type: "promotion",
      title: "Shared customer notice",
      message: "Audience read state must remain personal."
    });
    assert.strictEqual((await customerAgent
      .patch(`/api/customer/notifications/${sharedAudienceNotification._id}/read`)
      .send({})).status, 200);
    const firstCustomerUnread = await customerAgent.get("/api/customer/notifications?unread=true");
    assert.ok(!firstCustomerUnread.body.data.docs.some((notification) => notification._id === sharedAudienceNotification._id.toString()));
    const secondCustomerUnread = await secondCustomerAgent.get("/api/customer/notifications?unread=true");
    assert.ok(secondCustomerUnread.body.data.docs.some((notification) => notification._id === sharedAudienceNotification._id.toString()));
    const blockedCustomerBannerUpload = await customerAgent
      .post("/api/uploads")
      .field("purpose", "banner_image")
      .field("access", "public")
      .attach("file", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "banner.png");
    assert.strictEqual(blockedCustomerBannerUpload.status, 403);
    const avatarAsset = await UploadAsset.create({
      owner: customer._id,
      purpose: "profile_image",
      url: "https://assets.example.com/avatar.png",
      publicId: "profile-avatar-owned",
      resourceType: "image",
      format: "png",
      access: "public"
    });
    assert.strictEqual((await customerAgent
      .patch("/api/customer/profile/avatar")
      .send({ publicId: avatarAsset.publicId })).status, 200);
    assert.strictEqual((await UploadAsset.findById(avatarAsset._id)).relatedModel, "User");
    const customerOrder = await customerAgent
      .post("/api/orders/checkout")
      .send({
        items: [{ product: product._id.toString(), quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        paymentMethod: "Bank Transfer",
        couponCode: "OPEN10"
      });
    assert.strictEqual(customerOrder.status, 201);
    assert.strictEqual((await Product.findById(product._id)).stockQuantity, 6);

    const receipt = await UploadAsset.create({
      owner: customer._id,
      purpose: "payment_receipt",
      url: "https://assets.example.com/receipt.png",
      publicId: "payment-receipt-owned",
      resourceType: "image",
      format: "png",
      access: "private"
    });
    const submittedReceipt = await customerAgent
      .patch(`/api/orders/${customerOrder.body.data._id}/payment-receipt`)
      .send({ publicId: receipt.publicId });
    assert.strictEqual(submittedReceipt.status, 200);
    assert.strictEqual(submittedReceipt.body.data.payment.status, "Payment Submitted");
    assert.strictEqual((await UploadAsset.findById(receipt._id)).relatedModel, "Order");

    const unownedReceipt = await UploadAsset.create({
      purpose: "payment_receipt",
      url: "https://assets.example.com/unowned.png",
      publicId: "payment-receipt-unowned",
      resourceType: "image",
      format: "png",
      access: "private"
    });
    const rejectedReceipt = await customerAgent
      .patch(`/api/orders/${customerOrder.body.data._id}/payment-receipt`)
      .send({ publicId: unownedReceipt.publicId });
    assert.strictEqual(rejectedReceipt.status, 403);

    const complaintAsset = await UploadAsset.create({
      owner: customer._id,
      purpose: "complaint_attachment",
      url: "https://assets.example.com/complaint.png",
      publicId: "complaint-owned",
      resourceType: "image",
      format: "png",
      access: "private"
    });
    const complaint = await customerAgent
      .post("/api/customer/complaints")
      .send({
        type: "Order Issue",
        order: customerOrder.body.data.orderNumber,
        reason: "Package arrived damaged",
        attachment: {
          publicId: complaintAsset.publicId,
          url: "https://attacker.example.com/forged.png"
        }
      });
    assert.strictEqual(complaint.status, 201);
    assert.strictEqual(complaint.body.data.attachment.url, complaintAsset.url);
    assert.strictEqual((await UploadAsset.findById(complaintAsset._id)).relatedModel, "ComplaintReturn");
    const appendedComplaintNote = await adminAgent
      .post(`/api/admin/complaints/${complaint.body.data._id}/internal-notes`)
      .send({ note: "Reviewed by operations" });
    assert.strictEqual(appendedComplaintNote.status, 200);
    assert.strictEqual(appendedComplaintNote.body.data.internalNotes[0].createdBy, admin._id.toString());
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/complaints/${complaint.body.data._id}`)
      .send({ internalNotes: [] })).status, 400);
    assert.strictEqual((await customerAgent
      .patch(`/api/customer/complaints/${complaint.body.data._id}`)
      .send({ status: "Reopened" })).status, 409);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/complaints/${complaint.body.data._id}`)
      .send({ status: "Resolved" })).status, 200);
    assert.strictEqual((await customerAgent
      .patch(`/api/customer/complaints/${complaint.body.data._id}`)
      .send({ status: "Reopened", message: "Please review the replacement request again" })).status, 200);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/complaints/${complaint.body.data._id}`)
      .send({ assignedTo: customer._id.toString() })).status, 400);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/complaints/${complaint.body.data._id}`)
      .send({ assignedTo: admin._id.toString() })).status, 200);
    const reusedComplaintAsset = await customerAgent
      .post("/api/customer/complaints")
      .send({
        type: "Order Issue",
        reason: "Attempt to reuse attachment",
        attachment: { publicId: complaintAsset.publicId }
      });
    assert.strictEqual(reusedComplaintAsset.status, 400);

    const linkedForeignOrder = await customerAgent
      .post("/api/customer/complaints")
      .send({
        type: "Order Issue",
        order: guestOrder.body.data.orderNumber,
        reason: "Should not link"
      });
    assert.strictEqual(linkedForeignOrder.status, 400);

    const publicContact = await request(app)
      .post("/api/contact")
      .send({
        name: "Public Patient",
        phone: "+94 77 222 3344",
        email: "patient@example.com",
        inquiryType: "Prescription Inquiry",
        orderNumber: "RX-HELP-1",
        message: "Please ask a pharmacist to review this non-urgent prescription question."
      });
    assert.strictEqual(publicContact.status, 201);
    assert.strictEqual(publicContact.body.data.status, "Submitted");
    const publicContactTicket = await ComplaintReturn.findById(publicContact.body.data.id).lean();
    assert.ok(publicContactTicket);
    assert.strictEqual(publicContactTicket.type, "Complaint");
    assert.strictEqual(publicContactTicket.reason, "Contact Inquiry: Prescription Inquiry");
    assert.ok(publicContactTicket.message.includes("Public Patient"));
    assert.ok(publicContactTicket.message.includes("patient@example.com"));
    const publicContactNotification = await Notification.findOne({
      relatedModel: "ComplaintReturn",
      relatedId: publicContactTicket._id,
      type: "contact_support"
    }).lean();
    assert.ok(publicContactNotification);
    assert.strictEqual(publicContactNotification.audience, "Admin");
    assert.strictEqual(publicContactNotification.link, `/admin/complaints/${publicContactTicket._id}`);

    const question = await customerAgent
      .post("/api/customer/product-questions")
      .send({ product: product._id.toString(), question: "Can a pharmacist review my product question?" });
    assert.strictEqual(question.status, 201);
    const answeredQuestion = await adminAgent
      .patch(`/api/admin/product-questions/${question.body.data._id}`)
      .send({ answer: "A pharmacist will review medicine-specific questions.", status: "Answered" });
    assert.strictEqual(answeredQuestion.status, 200);
    assert.strictEqual(answeredQuestion.body.data.answeredBy._id, admin._id.toString());
    assert.ok(answeredQuestion.body.data.answeredAt);
    assert.strictEqual((await customerAgent
      .patch(`/api/customer/product-questions/${question.body.data._id}`)
      .send({})).status, 400);

    const reviewAsset = await UploadAsset.create({
      owner: customer._id,
      purpose: "review_photo",
      url: "https://assets.example.com/review.png",
      publicId: "review-photo-owned",
      resourceType: "image",
      format: "png",
      access: "private"
    });
    const review = await customerAgent
      .post("/api/customer/reviews")
      .send({
        product: product._id.toString(),
        rating: 4,
        text: "Pharmacist-reviewed customer feedback",
        photoAssetIds: [reviewAsset.publicId]
      });
    assert.strictEqual(review.status, 201);
    const reviewPhotoId = review.body.data.photos[0]._id;
    const moderatedPhoto = await adminAgent
      .patch(`/api/admin/reviews/${review.body.data._id}/photos/${reviewPhotoId}`)
      .send({ status: "Approved" });
    assert.strictEqual(moderatedPhoto.status, 200);
    assert.strictEqual(moderatedPhoto.body.data.photos[0].moderatedBy, admin._id.toString());
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/reviews/${review.body.data._id}`)
      .send({ status: "Approved" })).status, 200);
    const ratedProduct = await Product.findById(product._id);
    assert.strictEqual(ratedProduct.ratingAverage, 4);
    assert.strictEqual(ratedProduct.ratingCount, 1);
    const [curatedCompanion, hiddenCompanion] = await Product.create([
      {
        name: "Visible Curated Companion",
        slug: "visible-curated-companion",
        sku: "INT-COMPANION-VISIBLE",
        category: category._id,
        price: 75,
        stockQuantity: 4,
        isVisible: true
      },
      {
        name: "Hidden Curated Companion",
        slug: "hidden-curated-companion",
        sku: "INT-COMPANION-HIDDEN",
        category: category._id,
        price: 90,
        stockQuantity: 4,
        isVisible: false
      }
    ]);
    ratedProduct.frequentlyBoughtTogether = [curatedCompanion._id, hiddenCompanion._id];
    await ratedProduct.save();
    const publicReviewedProduct = await request(app).get(`/api/products/${product.slug}`);
    const publicReviewPhoto = publicReviewedProduct.body.data.reviews[0].photos[0];
    assert.match(publicReviewPhoto.url, /\/api\/uploads\/private\/review-photo-owned\?expires=\d+&token=/);
    assert.ok(!publicReviewPhoto.url.includes("assets.example.com"));
    assert.deepStrictEqual(
      publicReviewedProduct.body.data.frequentlyBoughtTogether.map((item) => item._id),
      [curatedCompanion._id.toString()]
    );
    assert.strictEqual((await customerAgent
      .patch(`/api/customer/reviews/${review.body.data._id}`)
      .send({})).status, 400);
    const editedReview = await customerAgent
      .patch(`/api/customer/reviews/${review.body.data._id}`)
      .send({ text: "Updated customer feedback for a fresh moderation pass" });
    assert.strictEqual(editedReview.status, 200);
    assert.strictEqual(editedReview.body.data.status, "Pending");
    assert.strictEqual((await Product.findById(product._id)).ratingCount, 0);

    const cancelledOrder = await customerAgent
      .patch(`/api/orders/${customerOrder.body.data._id}/cancel`)
      .send({ note: "Customer changed their mind" });
    assert.strictEqual(cancelledOrder.status, 200);
    assert.strictEqual((await Product.findById(product._id)).stockQuantity, 7);
    assert.strictEqual((await Coupon.findOne({ code: "OPEN10" })).usedCount, 1);
    assert.strictEqual((await adminAgent
      .patch(`/api/orders/${customerOrder.body.data._id}/verify-payment`)
      .send({ status: "Approved" })).status, 400);
    const repeatedCancel = await customerAgent
      .patch(`/api/orders/${customerOrder.body.data._id}/cancel`)
      .send({ note: "Repeated request" });
    assert.strictEqual(repeatedCancel.status, 400);
    assert.strictEqual((await Product.findById(product._id)).stockQuantity, 7);
    assert.strictEqual((await Coupon.findOne({ code: "OPEN10" })).usedCount, 1);

    const [mainBranch, secondBranch] = await Branch.create([
      { code: "MAIN", name: "Main Branch", address: "Main Street", status: "Active", isDefault: true },
      { code: "SECOND", name: "Second Branch", address: "Second Street", status: "Active" }
    ]);
    const branchStock = await BranchInventory.create({
      branch: mainBranch._id,
      product: product._id,
      stockQuantity: 2,
      lowStockThreshold: 1
    });
    const rejectedWrongBranchOrder = await customerAgent
      .post("/api/orders/checkout")
      .send({
        items: [{ product: product._id.toString(), quantity: 1 }],
        branch: secondBranch._id.toString(),
        fulfillmentMethod: "Store Pickup",
        paymentMethod: "Bank Transfer"
      });
    assert.strictEqual(rejectedWrongBranchOrder.status, 400);
    const branchOrder = await customerAgent
      .post("/api/orders/checkout")
      .send({
        items: [{ product: product._id.toString(), quantity: 1 }],
        branch: mainBranch._id.toString(),
        fulfillmentMethod: "Store Pickup",
        paymentMethod: "Bank Transfer"
      });
    assert.strictEqual(branchOrder.status, 201);
    assert.strictEqual((await Product.findById(product._id)).stockQuantity, 6);
    assert.strictEqual((await BranchInventory.findById(branchStock._id)).stockQuantity, 1);
    assert.strictEqual((await customerAgent.patch(`/api/orders/${branchOrder.body.data._id}/cancel`).send({ note: "Restore branch inventory" })).status, 200);
    assert.strictEqual((await Product.findById(product._id)).stockQuantity, 7);
    assert.strictEqual((await BranchInventory.findById(branchStock._id)).stockQuantity, 2);
    assert.strictEqual((await customerAgent
      .patch("/api/customer/profile")
      .send({ selectedBranch: secondBranch._id.toString() })).status, 200);
    const secondBranchProducts = await request(app).get(`/api/products?branch=${secondBranch._id}`);
    assert.strictEqual(secondBranchProducts.status, 200);
    assert.strictEqual(
      secondBranchProducts.body.data.docs.find((item) => item._id === product._id.toString()).stockStatus,
      "Out of Stock"
    );
    assert.strictEqual((await customerAgent.post(`/api/orders/${branchOrder.body.data._id}/reorder`)).body.data.items.length, 0);
    assert.strictEqual((await customerAgent
      .patch("/api/customer/profile")
      .send({ selectedBranch: "" })).status, 200);
    assert.strictEqual((await User.findById(customer._id)).selectedBranch, undefined);
    assert.strictEqual((await customerAgent
      .patch("/api/customer/profile")
      .send({ selectedBranch: mainBranch._id.toString() })).status, 200);
    const mainBranchProducts = await request(app).get(`/api/products?branch=${mainBranch._id}`);
    assert.strictEqual(mainBranchProducts.status, 200);
    assert.strictEqual(
      mainBranchProducts.body.data.docs.find((item) => item._id === product._id.toString()).stockStatus,
      "Low Stock"
    );
    const reorderedBranchItems = await customerAgent.post(`/api/orders/${branchOrder.body.data._id}/reorder`);
    assert.strictEqual(reorderedBranchItems.status, 200);
    assert.strictEqual(reorderedBranchItems.body.data.items[0].stockQuantity, 2);
    const defaultBranchGuestOrder = await request(app)
      .post("/api/orders/guest-checkout")
      .send({
        items: [{ product: product._id.toString(), quantity: 1 }],
        fulfillmentMethod: "Store Pickup",
        customerName: "Default Branch Guest",
        customerEmail: "default-branch-guest@example.com",
        customerPhone: "0773333333"
      });
    assert.strictEqual(defaultBranchGuestOrder.status, 201);
    assert.strictEqual(defaultBranchGuestOrder.body.data.branch, mainBranch._id.toString());
    assert.strictEqual((await BranchInventory.findById(branchStock._id)).stockQuantity, 1);
    const paidCancellationProduct = await Product.create({
      name: "Paid Cancellation Vitamins",
      slug: "paid-cancellation-vitamins",
      sku: "PAID-CANCEL-1",
      category: category._id,
      price: 300,
      stockQuantity: 2
    });
    const paidCancellationOrder = await customerAgent
      .post("/api/orders/checkout")
      .send({
        items: [{ product: paidCancellationProduct._id.toString(), quantity: 1 }],
        branch: mainBranch._id.toString(),
        fulfillmentMethod: "Store Pickup",
        paymentMethod: "Bank Transfer"
      });
    assert.strictEqual(paidCancellationOrder.status, 201);
    await Order.updateOne({ _id: paidCancellationOrder.body.data._id }, { $set: { "payment.status": "Paid" } });
    assert.strictEqual((await customerAgent
      .patch(`/api/orders/${paidCancellationOrder.body.data._id}/cancel`)
      .send({ note: "Paid customer cancellation attempt" })).status, 400);
    assert.strictEqual((await Product.findById(paidCancellationProduct._id)).stockQuantity, 1);

    const allocationProduct = await Product.create({
      name: "Branch Allocation Vitamins",
      slug: "branch-allocation-vitamins",
      sku: "BRANCH-ALLOC-1",
      category: category._id,
      price: 250,
      stockQuantity: 5
    });
    const createdAllocation = await adminAgent
      .post("/api/admin/branch-inventory")
      .send({
        branch: mainBranch._id.toString(),
        product: allocationProduct._id.toString(),
        stockQuantity: 3,
        reason: "Seed branch allocation"
      });
    assert.strictEqual(createdAllocation.status, 201);
    const allocationId = createdAllocation.body.data._id;
    assert.strictEqual((await StockMovement.findOne({ branchInventory: allocationId })).changeAmount, 3);
    assert.strictEqual((await adminAgent
      .post("/api/admin/branch-inventory")
      .send({
        branch: secondBranch._id.toString(),
        product: allocationProduct._id.toString(),
        stockQuantity: 3
      })).status, 400);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/products/${allocationProduct._id}`)
      .send({ stockQuantity: 2 })).status, 400);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/branch-inventory/${allocationId}`)
      .send({ stockQuantity: 4, reason: "Increase tested allocation" })).status, 200);
    assert.strictEqual((await adminAgent.delete(`/api/admin/branch-inventory/${allocationId}`)).status, 400);
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/branch-inventory/${allocationId}`)
      .send({ stockQuantity: 0, reason: "Clear tested allocation" })).status, 200);
    assert.strictEqual((await adminAgent.delete(`/api/admin/branch-inventory/${allocationId}`)).status, 200);

    const secondCategory = await Category.create({ name: "Personal Care", slug: "personal-care" });
    const missingCategoryId = new mongoose.Types.ObjectId();
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/products/${product._id}`)
      .send({ frequentlyBoughtTogether: [missingCategoryId.toString()] })).status, 400);
    assert.strictEqual((await adminAgent
      .patch("/api/admin/categories/reorder")
      .send({ items: [{ id: category._id.toString(), displayOrder: 1 }, { id: missingCategoryId.toString(), displayOrder: 2 }] })).status, 400);
    assert.strictEqual((await adminAgent
      .patch("/api/admin/categories/reorder")
      .send({ items: [{ id: category._id.toString(), displayOrder: 1 }, { id: category._id.toString(), displayOrder: 2 }] })).status, 400);
    assert.strictEqual((await adminAgent
      .patch("/api/admin/categories/reorder")
      .send({ items: [{ id: category._id.toString(), displayOrder: 1 }, { id: secondCategory._id.toString(), displayOrder: 2 }] })).status, 200);

    const forgedPrescription = await request(app)
      .post("/api/prescriptions")
      .send({
        customerName: "Guest Prescription",
        phone: "0772222222",
        uploads: [{ publicId: "missing-prescription-upload" }]
      });
    assert.strictEqual(forgedPrescription.status, 400);
    const guestClaimToken = crypto.randomBytes(32).toString("hex");
    const guestPrescriptionAsset = await UploadAsset.create({
      purpose: "prescription",
      url: "https://assets.example.com/guest-prescription.png",
      publicId: "guest-prescription-owned-by-capability",
      resourceType: "image",
      format: "png",
      access: "private",
      guestClaimTokenHash: crypto.createHash("sha256").update(guestClaimToken).digest("hex"),
      guestClaimExpiresAt: new Date(Date.now() + 15 * 60 * 1000)
    });
    const guestPrescription = await request(app)
      .post("/api/prescriptions")
      .send({
        customerName: "Guest Prescription",
        phone: "0772222222",
        uploads: [{ publicId: guestPrescriptionAsset.publicId, guestClaimToken }]
      });
    assert.strictEqual(guestPrescription.status, 201);
    assert.strictEqual((await UploadAsset.findById(guestPrescriptionAsset._id)).relatedModel, "PrescriptionRequest");
    assert.strictEqual((await adminAgent
      .patch(`/api/prescriptions/${guestPrescription.body.data._id}`)
      .send({ status: "Rejected/Closed", note: "Uploaded image is unreadable" })).status, 200);
    const prescriptionAnalytics = await adminAgent.get("/api/admin/analytics/prescriptions");
    assert.strictEqual(prescriptionAnalytics.status, 200);
    assert.ok(prescriptionAnalytics.body.data.averageReviewTimeMs >= 0);
    assert.strictEqual(
      prescriptionAnalytics.body.data.rejectionReasons.find((row) => row._id === "Uploaded image is unreadable")?.count,
      1
    );
    const inventoryAnalytics = await adminAgent.get("/api/admin/analytics/inventory");
    assert.strictEqual(inventoryAnalytics.status, 200);
    assert.ok(Array.isArray(inventoryAnalytics.body.data.deadStock));
    assert.ok(Array.isArray(inventoryAnalytics.body.data.turnoverRates));
    assert.strictEqual((await request(app)
      .post("/api/prescriptions")
      .send({
        customerName: "Guest Prescription Repeat",
        phone: "0772222222",
        uploads: [{ publicId: guestPrescriptionAsset.publicId, guestClaimToken }]
      })).status, 400);

    const webhook = await request(app)
      .post("/api/webhooks/payment")
      .send({ sessionId: "not-configured", status: "paid" });
    assert.strictEqual(webhook.status, 503);

    assert.strictEqual(await Order.countDocuments(), 6);
  });

  it("keeps operational review, catalog, and upload-policy boundaries consistent", async () => {
    const admin = await User.findOne({ role: "Super Admin" });
    const customer = await User.findOne({ role: "Customer" });
    const adminAgent = request.agent(app);
    assert.strictEqual((await adminAgent.post("/api/auth/login").send({
      email: admin.email,
      password: "Admin@12345"
    })).status, 200);
    assert.strictEqual((await adminAgent.get("/api/admin/backups")).status, 200);
    assert.strictEqual((await adminAgent.post("/api/admin/backups/run").send({})).status, 503);

    const recurringRequest = await MedicineSubscription.create({
      customer: customer._id,
      items: [{ productName: "Monthly review request", quantity: 1 }],
      deliveryAddress: "Review address"
    });
    const rejectedCustomerAssignment = await adminAgent
      .patch(`/api/admin/medicine-subscriptions/${recurringRequest._id}/review`)
      .send({ assignedTo: customer._id.toString() });
    assert.strictEqual(rejectedCustomerAssignment.status, 400);
    const acceptedStaffAssignment = await adminAgent
      .patch(`/api/admin/medicine-subscriptions/${recurringRequest._id}/review`)
      .send({ assignedTo: admin._id.toString(), status: "Active", note: "Reviewed by pharmacy staff" });
    assert.strictEqual(acceptedStaffAssignment.status, 200);
    assert.strictEqual(acceptedStaffAssignment.body.data.status, "Active");

    assert.strictEqual((await adminAgent.post("/api/chats").send({ message: "Staff-created support context" })).status, 400);
    await Promise.all([
      ContentBlock.create({
        key: "integration-public-announcement",
        type: "announcement",
        title: "Public announcement projection",
        status: "Active",
        updatedBy: admin._id
      }),
      AdvertisingPost.create({
        title: "Public advertising projection",
        status: "Active",
        createdBy: admin._id
      }),
      HealthTip.create({
        title: "Published health tip projection",
        slug: "published-health-tip-projection",
        excerpt: "Customer-facing excerpt",
        body: "Customer-facing body",
        status: "Published",
        publishedAt: new Date(),
        author: admin._id
      })
    ]);
    const publicHome = await request(app).get("/api/home");
    assert.strictEqual(publicHome.status, 200);
    assert.strictEqual(publicHome.body.data.blocks.find((block) => block.key === "integration-public-announcement").updatedBy, undefined);
    assert.strictEqual(publicHome.body.data.ads.find((ad) => ad.title === "Public advertising projection").createdBy, undefined);
    assert.strictEqual(publicHome.body.data.sections.healthTips.find((tip) => tip.slug === "published-health-tip-projection").author, undefined);
    const publicTips = await request(app).get("/api/health-tips");
    assert.strictEqual(publicTips.status, 200);
    assert.strictEqual(publicTips.body.data.docs.find((tip) => tip.slug === "published-health-tip-projection").author, undefined);

    const chatAsset = await UploadAsset.create({
      owner: admin._id,
      purpose: "chat_attachment",
      url: "https://assets.example.com/chat.png",
      publicId: "chat-single-thread-claim",
      resourceType: "image",
      format: "png",
      access: "private"
    });
    const staffCreatedChat = await adminAgent
      .post("/api/chats")
      .send({ customer: customer._id.toString(), message: "Staff-created support context", attachmentIds: [chatAsset._id.toString()] });
    assert.strictEqual(staffCreatedChat.status, 201);
    assert.strictEqual(staffCreatedChat.body.data.conversation.customer._id, customer._id.toString());
    assert.strictEqual(staffCreatedChat.body.data.conversation.messages[0].senderRole, "Super Admin");
    assert.strictEqual((await UploadAsset.findById(chatAsset._id)).relatedModel, "ChatConversation");
    assert.strictEqual((await adminAgent
      .post(`/api/chats/${staffCreatedChat.body.data.conversation._id}/messages`)
      .send({ message: "Same-thread retry reuse", attachmentIds: [chatAsset._id.toString()] })).status, 200);
    assert.strictEqual((await adminAgent
      .post("/api/chats")
      .send({ customer: customer._id.toString(), message: "Cross-thread reuse attempt", attachmentIds: [chatAsset._id.toString()] })).status, 400);
    const chatCustomerAgent = request.agent(app);
    assert.strictEqual((await chatCustomerAgent.post("/api/auth/login").send({
      email: customer.email,
      password: "Customer@12345"
    })).status, 200);
    const escalatedMedicalFollowUp = await chatCustomerAgent
      .post(`/api/chats/${staffCreatedChat.body.data.conversation._id}/messages`)
      .send({ message: "Can I take two tablets for pain?" });
    assert.strictEqual(escalatedMedicalFollowUp.status, 200);
    assert.match(escalatedMedicalFollowUp.body.data.messages.at(-1).body, /cannot give automatic diagnosis/i);
    assert.ok(await Notification.exists({
      audience: "Admin",
      relatedModel: "ChatConversation",
      relatedId: staffCreatedChat.body.data.conversation._id,
      type: "chat_escalated"
    }));
    const assignedChat = await adminAgent
      .patch(`/api/chats/${staffCreatedChat.body.data.conversation._id}/assign`)
      .send({});
    assert.strictEqual(assignedChat.status, 200);
    const chatStatusNotification = await Notification.findOne({
      recipient: customer._id,
      relatedModel: "ChatConversation",
      relatedId: staffCreatedChat.body.data.conversation._id,
      type: "chat_status_change"
    });
    assert.ok(chatStatusNotification);
    assert.strictEqual(chatStatusNotification.audience, undefined);

    const draftTip = await HealthTip.create({
      title: "Draft-only health tip",
      slug: "draft-only-health-tip",
      excerpt: "Should stay private",
      body: "Draft content",
      status: "Draft"
    });
    assert.strictEqual((await request(app).get(`/api/health-tips/${draftTip._id}`)).status, 404);

    const category = await Category.findOne();
    const reviewProduct = await Product.create({
      name: "Review Photo Product",
      slug: "review-photo-product",
      category: category._id,
      price: 100,
      stockQuantity: 2,
      isVisible: true
    });
    const reviewPhoto = await UploadAsset.create({
      owner: customer._id,
      purpose: "review_photo",
      url: "https://assets.example.com/review.png",
      publicId: "review-photo-single-claim",
      resourceType: "image",
      format: "png",
      access: "private"
    });
    const customerAgent = request.agent(app);
    assert.strictEqual((await customerAgent.post("/api/auth/login").send({
      email: customer.email,
      password: "Customer@12345"
    })).status, 200);
    const createdReview = await customerAgent
      .post("/api/customer/reviews")
      .send({ product: reviewProduct._id.toString(), rating: 5, text: "Photo claim test", photoAssetIds: [reviewPhoto.publicId] });
    assert.strictEqual(createdReview.status, 201);
    assert.strictEqual((await UploadAsset.findById(reviewPhoto._id)).relatedModel, "Review");
    await Review.findByIdAndUpdate(createdReview.body.data._id, { status: "Approved" });
    await Product.updateOne({ _id: reviewProduct._id }, { $set: { ratingAverage: 5, ratingCount: 1 } });
    const editedReview = await customerAgent
      .patch(`/api/customer/reviews/${createdReview.body.data._id}`)
      .send({ rating: 4, text: "Edited after purchase" });
    assert.strictEqual(editedReview.status, 200);
    assert.strictEqual(editedReview.body.data.status, "Pending");
    assert.strictEqual((await Product.findById(reviewProduct._id)).ratingCount, 0);
    await Review.findByIdAndUpdate(createdReview.body.data._id, { status: "Approved" });
    await Product.updateOne({ _id: reviewProduct._id }, { $set: { ratingAverage: 4, ratingCount: 1 } });
    const withdrawnReview = await customerAgent.delete(`/api/customer/reviews/${createdReview.body.data._id}`);
    assert.strictEqual(withdrawnReview.status, 200);
    assert.strictEqual((await Review.findById(createdReview.body.data._id)).status, "Deleted");
    assert.strictEqual((await Product.findById(reviewProduct._id)).ratingCount, 0);
    const visibleCustomerReviews = await customerAgent.get("/api/customer/reviews");
    assert.strictEqual(visibleCustomerReviews.body.data.docs.some((review) => review._id === createdReview.body.data._id), false);
    const secondReviewProduct = await Product.create({
      name: "Second Review Photo Product",
      slug: "second-review-photo-product",
      category: category._id,
      price: 120,
      stockQuantity: 2,
      isVisible: true
    });
    assert.strictEqual((await customerAgent
      .post("/api/customer/reviews")
      .send({ product: secondReviewProduct._id.toString(), rating: 4, text: "Reuse attempt", photoAssetIds: [reviewPhoto.publicId] })).status, 400);
    const supplier = await Supplier.create({ name: "PO Integration Supplier" });
    const mainBranch = await Branch.findOne({ code: "MAIN" });
    const packProduct = await Product.create({
      name: "PO Variant Product",
      slug: "po-variant-product",
      category: category._id,
      price: 250,
      stockQuantity: 0,
      variants: [{ label: "30 tablets", sku: "PO-PACK-30", price: 250, stockQuantity: 0 }]
    });
    const packId = packProduct.variants[0]._id;
    const rejectedForgedPurchaseOrder = await adminAgent
      .post("/api/admin/purchase-orders")
      .send({
        poNumber: "PO-FORGED-RECEIPT",
        supplier: supplier._id.toString(),
        items: [{ product: packProduct._id.toString(), variantId: packId.toString(), quantity: 3, receivedQuantity: 3 }]
      });
    assert.strictEqual(rejectedForgedPurchaseOrder.status, 400);
    const createdPurchaseOrder = await adminAgent
      .post("/api/admin/purchase-orders")
      .send({
        poNumber: "PO-INTEGRATION-1",
        supplier: supplier._id.toString(),
        branch: mainBranch._id.toString(),
        items: [{ product: packProduct._id.toString(), variantId: packId.toString(), quantity: 3 }]
      });
    assert.strictEqual(createdPurchaseOrder.status, 201);
    const purchaseOrder = await PurchaseOrder.findById(createdPurchaseOrder.body.data._id);
    assert.ok(purchaseOrder);
    assert.strictEqual(purchaseOrder.createdBy.toString(), admin._id.toString());
    assert.strictEqual(purchaseOrder.items[0].receivedQuantity, 0);
    const purchaseOrderItemId = purchaseOrder.items[0]._id.toString();
    const partialReceipt = await adminAgent
      .post(`/api/admin/purchase-orders/${purchaseOrder._id}/receive`)
      .send({ items: [{ itemId: purchaseOrderItemId, quantity: 2 }] });
    assert.strictEqual(partialReceipt.status, 200);
    assert.strictEqual(partialReceipt.body.data.status, "Partially Received");
    assert.strictEqual((await adminAgent
      .patch(`/api/admin/purchase-orders/${purchaseOrder._id}`)
      .send({ items: [{ product: packProduct._id.toString(), variantId: packId.toString(), quantity: 4 }] })).status, 400);
    assert.strictEqual((await adminAgent.delete(`/api/admin/purchase-orders/${purchaseOrder._id}`)).status, 400);
    let refreshedPackProduct = await Product.findById(packProduct._id);
    assert.strictEqual(refreshedPackProduct.stockQuantity, 2);
    assert.strictEqual(refreshedPackProduct.variants.id(packId).stockQuantity, 2);
    const finalReceipt = await adminAgent
      .post(`/api/admin/purchase-orders/${purchaseOrder._id}/receive`)
      .send({ items: [{ itemId: purchaseOrderItemId, quantity: 1 }] });
    assert.strictEqual(finalReceipt.status, 200);
    assert.strictEqual(finalReceipt.body.data.status, "Received");
    refreshedPackProduct = await Product.findById(packProduct._id);
    assert.strictEqual(refreshedPackProduct.stockQuantity, 3);
    assert.strictEqual(refreshedPackProduct.variants.id(packId).stockQuantity, 3);
    const receivedBranchStock = await BranchInventory.findOne({ branch: mainBranch._id, product: packProduct._id, variantId: packId });
    assert.strictEqual(receivedBranchStock.stockQuantity, 3);
    assert.strictEqual(await StockMovement.countDocuments({ linkedPurchaseOrder: purchaseOrder._id }), 2);

    await UploadPolicy.findOneAndUpdate(
      { key: "default" },
      { key: "default", maxUploadMb: 1 },
      { upsert: true }
    );
    const oversizedPng = Buffer.alloc(2 * 1024 * 1024);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(oversizedPng);
    await assert.rejects(
      uploadToCloudinary({
        file: {
          buffer: oversizedPng,
          mimetype: "image/png",
          size: oversizedPng.length,
          originalname: "oversized.png"
        },
        purpose: "prescription",
        owner: customer._id
      }),
      /Upload exceeds the 1 MB policy limit/
    );

    const refreshOnlyLogoutAgent = request.agent(app);
    const refreshOnlyLogoutLogin = await refreshOnlyLogoutAgent.post("/api/auth/login").send({
      email: customer.email,
      password: "Customer@12345"
    });
    assert.strictEqual(refreshOnlyLogoutLogin.status, 200);
    const refreshCookie = refreshOnlyLogoutLogin.headers["set-cookie"]
      .find((cookie) => cookie.startsWith("refreshToken="))
      .split(";")[0];
    assert.strictEqual((await request(app).post("/api/auth/logout").set("Cookie", refreshCookie)).status, 200);
    assert.strictEqual((await User.findById(customer._id).select("+refreshTokenHash")).refreshTokenHash, undefined);
  });

  it("enforces RBAC by denying customers from admin-only order status updates", async () => {
    const customerUser = await User.create({
      name: "RBAC Customer",
      email: "rbac-customer-int@example.com",
      password: "Password123!",
      role: "Customer"
    });
    const customerToken = signAccessToken(customerUser);

    const adminUser = await User.create({
      name: "RBAC Admin",
      email: "rbac-admin-int@example.com",
      password: "Password123!",
      role: "Admin",
      permissions: [PERMISSIONS.MANAGE_ORDERS]
    });
    const adminToken = signAccessToken(adminUser);

    const order = await Order.create({
      customer: customerUser._id,
      orderNumber: "ORD-RBAC-INT-001",
      fulfillmentMethod: "Delivery",
      items: [],
      subtotal: 0,
      total: 0,
      status: "Pending"
    });

    // Customer must be denied
    const denied = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ status: "Confirmed" });
    assert.strictEqual(denied.status, 403);
    assert.strictEqual(denied.body.success, false);

    // Admin must be allowed
    const allowed = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "Confirmed" });
    assert.strictEqual(allowed.status, 200);
    assert.strictEqual(allowed.body.success, true);
    assert.strictEqual(allowed.body.data.status, "Confirmed");
  });

  it("handles the user consent, data export, and admin deletion request lifecycle", async () => {
    const { ConsentRecord } = await import("../src/models/ConsentRecord.js");
    const { DataDeletionRequest } = await import("../src/models/DataDeletionRequest.js");

    const privacyCustomer = await User.create({
      name: "Privacy Tester",
      email: "privacy_tester@pharmacy.test",
      phone: "0711122334",
      password: "Customer@12345",
      role: "Customer",
      status: "Active"
    });

    const privacyAdmin = await User.create({
      name: "Super Admin Privacy",
      email: "super_admin_privacy@pharmacy.test",
      phone: "0722233445",
      password: "Admin@12345",
      role: "Super Admin",
      status: "Active"
    });

    const customerAgent = request.agent(app);
    const adminAgent = request.agent(app);

    const customerLogin = await customerAgent.post("/api/auth/login").send({
      email: "privacy_tester@pharmacy.test",
      password: "Customer@12345"
    });
    assert.strictEqual(customerLogin.status, 200);

    const adminLogin = await adminAgent.post("/api/auth/login").send({
      email: "super_admin_privacy@pharmacy.test",
      password: "Admin@12345"
    });
    assert.strictEqual(adminLogin.status, 200);

    // 1. Record Consent
    const consentRes = await customerAgent
      .post("/api/customer/consent")
      .send({ policyVersion: "2026-07" });
    assert.strictEqual(consentRes.status, 200);
    assert.strictEqual(consentRes.body.success, true);

    const consentInDb = await ConsentRecord.findOne({ user: privacyCustomer._id });
    assert.ok(consentInDb);
    assert.strictEqual(consentInDb.policyVersion, "2026-07");

    // 2. Data Export
    const exportRes = await customerAgent.get("/api/customer/data-export");
    assert.strictEqual(exportRes.status, 200);
    assert.match(exportRes.headers["content-disposition"], /attachment; filename="pharmacy-data-export-/);
    assert.strictEqual(exportRes.body.success, true);
    assert.strictEqual(exportRes.body.data.personalDetails.email, "privacy_tester@pharmacy.test");

    // 3. Deletion Request
    const deletionRequestRes = await customerAgent
      .post("/api/customer/delete-request")
      .send({ reason: "Right to be forgotten request" });
    assert.strictEqual(deletionRequestRes.status, 200);
    assert.strictEqual(deletionRequestRes.body.success, true);

    const pendingRequest = await DataDeletionRequest.findOne({ user: privacyCustomer._id });
    assert.ok(pendingRequest);
    assert.strictEqual(pendingRequest.status, "pending");

    // 4. Admin List
    const listRes = await adminAgent.get("/api/admin/privacy/deletions");
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.body.success, true);
    const found = listRes.body.data.some(r => r._id.toString() === pendingRequest._id.toString());
    assert.ok(found);

    // 5. Admin Approve (Anonymization)
    const processRes = await adminAgent
      .post(`/api/admin/privacy/deletions/${pendingRequest._id}`)
      .send({ status: "approved", adminNote: "Verified" });
    assert.strictEqual(processRes.status, 200);
    assert.strictEqual(processRes.body.success, true);

    const deletedUser = await User.findById(privacyCustomer._id);
    assert.ok(deletedUser);
    assert.strictEqual(deletedUser.name, "Anonymized User");
    assert.match(deletedUser.email, /anonymized_.*@pharmacy.test/);
    assert.strictEqual(deletedUser.status, "Deactivated");
  });
});
