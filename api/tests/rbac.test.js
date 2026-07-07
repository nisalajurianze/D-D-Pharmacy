import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import { app } from "../src/app.js";
import { User } from "../src/models/User.js";
import { Order } from "../src/models/Order.js";
import { signAccessToken as generateToken } from "../src/middleware/auth.js";
import { PERMISSIONS } from "../src/constants/permissions.js";

describe("RBAC Authorization Tests", () => {
  let customerUser;
  let adminUser;
  let customerToken;
  let adminToken;
  let orderId;

  before(async () => {
    customerUser = await User.create({
      firstName: "Customer",
      lastName: "User",
      email: "rbac-customer@example.com",
      password: "Password123!",
      role: "CUSTOMER"
    });
    customerToken = generateToken(customerUser);

    adminUser = await User.create({
      firstName: "Admin",
      lastName: "User",
      email: "rbac-admin@example.com",
      password: "Password123!",
      role: "ADMIN",
      permissions: [PERMISSIONS.MANAGE_ORDERS]
    });
    adminToken = generateToken(adminUser);

    const order = await Order.create({
      customer: customerUser._id,
      orderNumber: "ORD-RBAC-001",
      paymentMethod: "CASH_ON_DELIVERY",
      items: [],
      subTotal: 0,
      total: 0,
      status: "PENDING"
    });
    orderId = order._id.toString();
  });

  after(async () => {
    await User.deleteMany({ email: { $in: ["rbac-customer@example.com", "rbac-admin@example.com"] } });
    await Order.deleteMany({ orderNumber: "ORD-RBAC-001" });
  });

  it("Customer should be denied from updating order status (Requires Admin)", async () => {
    const res = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ status: "CONFIRMED" });
      
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.success, false);
  });

  it("Admin should be allowed to update order status", async () => {
    const res = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "CONFIRMED" });
      
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.status, "CONFIRMED");
  });
});
