import { describe, it } from "node:test";
import assert from "node:assert";
import request from "supertest";
import { app } from "../src/app.js";

describe("Chatbot API", () => {
  it("should reply to a greeting normally", async () => {
    const response = await request(app)
      .post("/api/chatbot")
      .send({ message: "Hello there!" });
    
    assert.strictEqual(response.status, 200);
    const body = response.body;
    assert.strictEqual(body.success, true);
    assert.ok(body.data);
    assert.strictEqual(body.data.intent, "greeting");
    assert.strictEqual(body.data.safetyEscalation, false);
    assert.ok(body.data.reply.includes("Hello!"));
  });

  it("should block medical advice requests and flag for safety escalation", async () => {
    const response = await request(app)
      .post("/api/chatbot")
      .send({ message: "What dosage of paracetamol should I take for a fever?" });
    
    assert.strictEqual(response.status, 200);
    const body = response.body;
    assert.strictEqual(body.success, true);
    assert.ok(body.data);
    assert.strictEqual(body.data.intent, "medical_review_required");
    assert.strictEqual(body.data.safetyEscalation, true);
    assert.ok(body.data.reply.includes("cannot give automatic diagnosis"));
  });

  it("should keep medical questions blocked when they also mention price or stock", async () => {
    const response = await request(app)
      .post("/api/chatbot")
      .send({ message: "What is the price of the best medicine for fever, and is it in stock?" });

    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.body.data.intent, "medical_review_required");
    assert.strictEqual(response.body.data.safetyEscalation, true);
  });

  it("should handle empty or missing messages gracefully", async () => {
    const response = await request(app)
      .post("/api/chatbot")
      .send({ message: "" });
    
    assert.strictEqual(response.status, 200);
    const body = response.body;
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.intent, "empty");
    assert.strictEqual(body.data.safetyEscalation, false);
  });
});
