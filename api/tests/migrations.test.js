import { after, before, describe, it } from "node:test";
import assert from "node:assert";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { MigrationRun } from "../src/models/MigrationRun.js";
import { up, down } from "../src/migrations/20260716000000-init-system.js";

let mongod;

describe("Schema Migrations", () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri("pharmacy-migrations-test");
    await mongoose.connect(uri);
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  it("registers MigrationRun schema and creates model instance", async () => {
    const run = new MigrationRun({
      version: "20260716000000",
      name: "init-system",
      status: "completed"
    });

    await run.save();

    const retrieved = await MigrationRun.findOne({ version: "20260716000000" });
    assert.ok(retrieved);
    assert.strictEqual(retrieved.name, "init-system");
    assert.strictEqual(retrieved.status, "completed");
  });

  it("executes the init-system migration up/down steps on direct connection", async () => {
    const dbConnection = mongoose.connection;

    // Execute up()
    await up(dbConnection);

    // Check if the collection list includes migration_runs
    const collections = await dbConnection.db.listCollections().toArray();
    const hasMigrationRuns = collections.some(col => col.name === "migration_runs");
    assert.ok(hasMigrationRuns);

    // Execute down()
    await down(dbConnection);
  });
});
