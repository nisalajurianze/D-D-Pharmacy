import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { MigrationRun } from "../models/MigrationRun.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.resolve(scriptDirectory, "../migrations");

// Ensure models are registered (including MigrationRun)
import "../models/MigrationRun.js";

async function run() {
  console.log("Connecting to database for schema migrations...");
  await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10_000,
    retryWrites: true,
    retryReads: true
  });

  const dbConnection = mongoose.connection;

  try {
    // Read all files from migrations folder
    const files = await readdir(migrationsDirectory);
    const migrationFiles = files
      .filter((name) => name.endsWith(".js"))
      .sort(); // ensures ascending order by timestamp version prefix

    console.log(`Found ${migrationFiles.length} migration file(s) in folder.`);

    for (const filename of migrationFiles) {
      const match = filename.match(/^(\d+)-(.+)\.js$/);
      if (!match) {
        console.warn(`Skipping invalid migration filename format: ${filename}`);
        continue;
      }

      const [_, version, name] = match;

      // Check if migration has already been completed successfully
      const existing = await MigrationRun.findOne({ version, status: "completed" });
      if (existing) {
        console.log(`Migration ${version}-${name} already applied. Skipping.`);
        continue;
      }

      console.log(`Applying migration: ${version}-${name}...`);

      // Mark as running (upsert if exists failed/partially)
      await MigrationRun.findOneAndUpdate(
        { version },
        { name, status: "running", error: null },
        { upsert: true, new: true }
      );

      // Dynamically import the migration file
      const migrationUrl = pathToFileURL(path.join(migrationsDirectory, filename)).href;
      const { up, down } = await import(migrationUrl);

      if (typeof up !== "function") {
        throw new Error(`Migration ${filename} does not export an up() function.`);
      }

      try {
        // Run migration logic with the direct database connection wrapper
        await up(dbConnection);

        // Update to completed
        await MigrationRun.findOneAndUpdate(
          { version },
          { status: "completed" }
        );
        console.log(`Migration ${version}-${name} completed successfully.`);
      } catch (err) {
        console.error(`Migration ${version}-${name} failed! Triggering rollback down()...`);

        // Record failure
        await MigrationRun.findOneAndUpdate(
          { version },
          { status: "failed", error: err.stack || err.message }
        );

        // Rollback attempt
        if (typeof down === "function") {
          try {
            await down(dbConnection);
            console.log(`Rollback logic completed for migration ${version}-${name}.`);
          } catch (rollbackErr) {
            console.error(`Rollback logic failed for migration ${version}-${name}!`, rollbackErr);
          }
        }

        // Stop executing further migrations to remain fail-closed
        throw err;
      }
    }

    console.log("All pending schema migrations processed successfully.");
  } catch (error) {
    console.error("Migration execution aborted:", error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected from database.");
  }
}

run();
