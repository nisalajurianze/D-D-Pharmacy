import { after, before, describe, it } from "node:test";
import assert from "node:assert";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { Product } from "../src/models/Product.js";
import { Order } from "../src/models/Order.js";
import { PharmacistOverrideLog } from "../src/models/PharmacistOverrideLog.js";

let mongod;

describe("Medicine Regulation & Classifications", () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri("pharmacy-medicine-test");
    await mongoose.connect(uri);
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  it("successfully registers medicineClassification and maxFulfillmentQuantity on Product schema", async () => {
    const product = new Product({
      name: "Medication with limits",
      slug: "medication-with-limits",
      category: new mongoose.Types.ObjectId(),
      price: 150,
      stockQuantity: 100,
      medicineClassification: "Controlled",
      maxFulfillmentQuantity: 5
    });

    await product.save();

    const retrieved = await Product.findById(product._id);
    assert.strictEqual(retrieved.medicineClassification, "Controlled");
    assert.strictEqual(retrieved.maxFulfillmentQuantity, 5);
  });

  it("enforces immutability on PharmacistOverrideLog entries", async () => {
    const pharmacist = new mongoose.Types.ObjectId();
    const order = new mongoose.Types.ObjectId();
    const product = new mongoose.Types.ObjectId();

    const log = new PharmacistOverrideLog({
      pharmacist,
      order,
      product,
      overriddenRule: "QuantityLimitExceeded",
      overrideReason: "Chronic patient required double dosage approved by doctor"
    });

    await log.save();

    // Attempting to modify must fail
    log.overrideReason = "Modified reason";
    await assert.rejects(
      log.save(),
      /Pharmacist override logs are immutable/
    );
  });
});
