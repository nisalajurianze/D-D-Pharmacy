import mongoose from "mongoose";
import { env } from "../config/env.js";

export function usesProductionTransactions() {
  return env.NODE_ENV === "production";
}

export async function withProductionTransaction(work) {
  if (!usesProductionTransactions()) return work();
  return mongoose.connection.transaction(work, {
    readPreference: "primary",
    readConcern: { level: "snapshot" },
    writeConcern: { w: "majority" }
  });
}
