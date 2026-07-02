import mongoose from "mongoose";
import { taskStatuses } from "../constants/enums.js";

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 240 },
    description: { type: String, trim: true, maxlength: 5000 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    contextType: {
      type: String,
      enum: ["Order", "Prescription", "Product Question", "Complaint", "Customer Message", "General"],
      default: "General"
    },
    contextId: mongoose.Schema.Types.ObjectId,
    status: { type: String, enum: taskStatuses, default: "Assigned" },
    dueAt: Date,
    priority: { type: String, enum: ["Low", "Normal", "High", "Urgent"], default: "Normal" },
    recurrence: {
      enabled: { type: Boolean, default: false },
      frequency: { type: String, enum: ["None", "Daily", "Weekly", "Monthly"], default: "None" },
      interval: { type: Number, min: 1, max: 365, default: 1 },
      nextRunAt: Date,
      endsAt: Date
    }
  },
  { timestamps: true }
);

taskSchema.index({ assignedTo: 1, status: 1, dueAt: 1 });
taskSchema.index({ contextType: 1, contextId: 1 });
taskSchema.index({ "recurrence.enabled": 1, "recurrence.nextRunAt": 1 });

export const Task = mongoose.model("Task", taskSchema);
