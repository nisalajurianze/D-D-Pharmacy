import { describe, it } from "node:test";
import assert from "node:assert";
import { filterSensitiveFields } from "../src/controllers/productController.js";

describe("Product Sensitive Fields Filtering", () => {
  const dummyProduct = {
    name: "Aspirin",
    slug: "aspirin",
    price: 9.99,
    stockQuantity: 150,
    lowStockThreshold: 10,
    batchNumber: "B12345",
    supplier: { name: "MedSupply Co" },
    internalNotes: [{ note: "Check expiry soon" }]
  };

  it("should preserve all fields for admin users", () => {
    const result = filterSensitiveFields(dummyProduct, true);
    assert.strictEqual(result.stockQuantity, 150);
    assert.strictEqual(result.lowStockThreshold, 10);
    assert.strictEqual(result.batchNumber, "B12345");
    assert.deepStrictEqual(result.supplier, { name: "MedSupply Co" });
    assert.deepStrictEqual(result.internalNotes, [{ note: "Check expiry soon" }]);
  });

  it("should strip sensitive fields for non-admin (customer or guest) users", () => {
    const result = filterSensitiveFields(dummyProduct, false);
    assert.strictEqual(result.name, "Aspirin");
    assert.strictEqual(result.price, 9.99);
    assert.strictEqual(result.stockQuantity, undefined);
    assert.strictEqual(result.lowStockThreshold, undefined);
    assert.strictEqual(result.batchNumber, undefined);
    assert.strictEqual(result.supplier, undefined);
    assert.strictEqual(result.internalNotes, undefined);
  });
});
