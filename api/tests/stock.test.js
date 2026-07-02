import { describe, it } from "node:test";
import assert from "node:assert";
import mongoose from "mongoose";
import { Product } from "../src/models/Product.js";

// Dummy test to check model initialization and getStockStatus mapping
describe("Product Model Schema & Indexes", () => {
  it("should initialize Product model correctly", () => {
    assert.ok(Product);
    assert.strictEqual(Product.modelName, "Product");
  });

  it("should have correct text index configurations", () => {
    const indexes = Product.schema.indexes();
    const textIndex = indexes.find(idx => idx[0] && Object.values(idx[0]).includes("text"));
    assert.ok(textIndex, "Should have a text index defined for product search");
  });
});
