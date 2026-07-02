import mongoose from "mongoose";
import { PERMISSIONS } from "../constants/permissions.js";

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000 },
    permissions: {
      type: [String],
      validate: {
        validator(values) {
          return values.length <= Object.keys(PERMISSIONS).length && values.every((value) => Object.values(PERMISSIONS).includes(value));
        },
        message: "Role contains an unsupported permission"
      }
    },
    systemRole: { type: Boolean, default: false },
    status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

roleSchema.index({ name: "text", description: "text" });

export const Role = mongoose.model("Role", roleSchema);
