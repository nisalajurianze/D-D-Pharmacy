import { app } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import mongoose from "mongoose";
import { startScheduledJobs, stopScheduledJobs } from "./services/scheduledJobsService.js";
import { closeSecurityResources } from "./middleware/security.js";
import { closeRealtime, initializeRealtime } from "./services/realtimeService.js";

async function start() {
  await connectDatabase();
  const server = app.listen(env.PORT, () => {
    console.log(`Premium Pharmacy API running on port ${env.PORT}`);
  });
  initializeRealtime(server);
  if (env.NODE_ENV !== "test") startScheduledJobs();

  process.on("SIGTERM", () => gracefulShutdown(server));
  process.on("SIGINT", () => gracefulShutdown(server));
}

let isShuttingDown = false;
async function gracefulShutdown(server) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log("Shutting down gracefully...");
  stopScheduledJobs();

  const forceTimer = setTimeout(() => {
    console.warn("Force closing remaining connections after timeout");
    server.closeAllConnections?.();
    process.exit(1);
  }, 10_000);
  forceTimer.unref?.();

  await Promise.allSettled([
    closeRealtime?.(),
    closeSecurityResources()
  ]);

  server.close(async () => {
    try {
      await mongoose.connection.close(false);
      console.log("MongoDB connection closed");
    } catch (err) {
      console.error("Error closing MongoDB connection", err);
    } finally {
      clearTimeout(forceTimer);
      process.exit(0);
    }
  });
  server.closeIdleConnections?.();
}

start().catch((error) => {
  console.error("Failed to start API");
  console.error(error);
  process.exit(1);
});
