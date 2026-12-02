import mongoose from "mongoose";

const migrationRunSchema = new mongoose.Schema(
  {
    version: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    name: {
      type: String,
      required: true
    },
    status: {
      type: String,
      required: true,
      enum: ["running", "completed", "failed"],
      default: "running"
    },
    appliedAt: {
      type: Date,
      default: Date.now
    },
    error: {
      type: String
    }
  },
  {
    timestamps: true,
    collection: "migration_runs"
  }
);

export const MigrationRun = mongoose.model("MigrationRun", migrationRunSchema);
