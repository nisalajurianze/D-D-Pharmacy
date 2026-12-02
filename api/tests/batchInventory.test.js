import { after, before, describe, it } from "node:test";
import assert from "node:assert";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { allocateBatchStock, rollbackBatchAllocation, recallBatchNumber } from "../src/services/batchAllocationService.js";

let mongod;

describe("FEFO & Batch Inventory", () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri("pharmacy-batch-test");
    await mongoose.connect(uri);
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  it("performs FEFO allocation sorting batches by expiry date", async () => {
    const product = new mongoose.Types.ObjectId();
    const branch = new mongoose.Types.ObjectId();

    // Create a batch expiring in 3 days
    const batchNear = new InventoryBatch({
      batchNumber: "BATCH-NEAR",
      product,
      branch,
      expiryDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      quantity: 10,
      initialQuantity: 10
    });

    // Create a batch expiring in 10 days
    const batchFar = new InventoryBatch({
      batchNumber: "BATCH-FAR",
      product,
      branch,
      expiryDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      quantity: 15,
      initialQuantity: 15
    });

    await batchNear.save();
    await batchFar.save();

    // Allocate 12 units (should take 10 from near, 2 from far)
    const allocations = await allocateBatchStock(product, null, branch, 12);

    assert.strictEqual(allocations.length, 2);
    assert.strictEqual(allocations[0].batchNumber, "BATCH-NEAR");
    assert.strictEqual(allocations[0].quantity, 10);
    assert.strictEqual(allocations[1].batchNumber, "BATCH-FAR");
    assert.strictEqual(allocations[1].quantity, 2);

    // Verify database updates
    const updatedNear = await InventoryBatch.findOne({ batchNumber: "BATCH-NEAR" });
    const updatedFar = await InventoryBatch.findOne({ batchNumber: "BATCH-FAR" });

    assert.strictEqual(updatedNear.quantity, 0);
    assert.strictEqual(updatedFar.quantity, 13);
  });

  it("blocks allocation of recalled batches", async () => {
    const product = new mongoose.Types.ObjectId();
    const branch = new mongoose.Types.ObjectId();

    const recallBatch = new InventoryBatch({
      batchNumber: "BATCH-RECALL-TEST",
      product,
      branch,
      expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      quantity: 50,
      initialQuantity: 50
    });

    await recallBatch.save();

    // Mark as recalled
    await recallBatchNumber("BATCH-RECALL-TEST");

    // Try allocating - should fail since it's recalled
    await assert.rejects(
      allocateBatchStock(product, null, branch, 10),
      /Insufficient trace-certified batch inventory/
    );
  });

  it("rolls back batch allocation successfully", async () => {
    const product = new mongoose.Types.ObjectId();
    const branch = new mongoose.Types.ObjectId();

    const batch = new InventoryBatch({
      batchNumber: "BATCH-ROLLBACK-TEST",
      product,
      branch,
      expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      quantity: 20,
      initialQuantity: 20
    });

    await batch.save();

    const allocations = await allocateBatchStock(product, null, branch, 5);
    const updated = await InventoryBatch.findById(batch._id);
    assert.strictEqual(updated.quantity, 15);

    // Rollback
    await rollbackBatchAllocation(allocations);
    const rolledBack = await InventoryBatch.findById(batch._id);
    assert.strictEqual(rolledBack.quantity, 20);
  });
});
