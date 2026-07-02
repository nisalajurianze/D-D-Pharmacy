import { app } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import mongoose from "mongoose";
import { startScheduledJobs, stopScheduledJobs } from "./services/scheduledJobsService.js";
import { initializeRealtime } from "./services/realtimeService.js";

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

async function gracefulShutdown(server) {
  console.log("Shutting down gracefully...");
  stopScheduledJobs();
  server.close(() => {
    mongoose.connection.close(false).then(() => {
      console.log("MongoDB connection closed");
      process.exit(0);
    });
  });
}

start().catch((error) => {
  console.error("Failed to start API");
  console.error(error);
  process.exit(1);
});
