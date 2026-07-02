import { describe, it } from "node:test";
import assert from "node:assert";
import request from "supertest";
import { app } from "../src/app.js";
import { BranchSetting, DeliverySetting, LoyaltySetting, UploadPolicy } from "../src/models/Settings.js";

describe("Public Settings Endpoint", () => {
  it("should return public settings with loyalty and delivery details", async () => {
    // Stub findOne methods on mongoose models to return mock data
    const origBranchFindOne = BranchSetting.findOne;
    const origDeliveryFindOne = DeliverySetting.findOne;
    const origLoyaltyFindOne = LoyaltySetting.findOne;
    const origUploadPolicyFindOne = UploadPolicy.findOne;

    BranchSetting.findOne = async () => ({ key: "default", name: "Premium Pharmacy" });
    DeliverySetting.findOne = async () => ({ key: "default", areas: [{ name: "Colombo 1", fee: 200 }] });
    LoyaltySetting.findOne = async () => ({
      key: "default",
      enabled: true,
      allowRedeemForDiscount: true,
      currencyPerPoint: 1,
      minimumRedeemPoints: 100,
      earnPointsPerCurrency: 0.05
    });
    UploadPolicy.findOne = async () => ({
      key: "default",
      maxUploadMb: 8,
      allowedMimeTypes: ["image/jpeg", "application/pdf"]
    });

    try {
      const response = await request(app).get("/api/settings");
      assert.strictEqual(response.status, 200);
      const body = response.body;
      assert.strictEqual(body.success, true);
      assert.ok(body.data);
      assert.strictEqual(body.data.branch.name, "Premium Pharmacy");
      assert.strictEqual(body.data.loyalty.enabled, true);
      assert.strictEqual(body.data.uploadPolicy.maxUploadMb, 8);
    } finally {
      // Restore original methods
      BranchSetting.findOne = origBranchFindOne;
      DeliverySetting.findOne = origDeliveryFindOne;
      LoyaltySetting.findOne = origLoyaltyFindOne;
      UploadPolicy.findOne = origUploadPolicyFindOne;
    }
  });
});
