import { describe, it } from "node:test";
import assert from "node:assert";
import request from "supertest";
import { app } from "../src/app.js";

describe("Auth API", { skip: true }, () => {
  it("should return 401 for missing auth token", async () => {
    const response = await request(app).get("/api/auth/me");
    assert.strictEqual(response.status, 401);
  });
});

describe("Health Check", () => {
  it("should return ok status", async () => {
    const response = await request(app).get("/api/health");
    const data = response.body;
    assert.strictEqual(response.status, 200);
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.status, "ok");
  });

  it("should expose disabled mobile Turnstile config when keys are blank", async () => {
    const response = await request(app).get("/api/mobile/turnstile/config");
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.body.success, true);
    assert.strictEqual(response.body.data.enabled, false);
  });
});
