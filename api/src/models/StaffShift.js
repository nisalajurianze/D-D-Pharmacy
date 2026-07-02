import mongoose from "mongoose";

const staffShiftSchema = new mongoose.Schema(
  {
    staff: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    roleLabel: { type: String, trim: true, default: "Pharmacist", maxlength: 120 },
    channel: { type: String, enum: ["Store", "Chat", "Delivery", "Prescription", "All"], default: "All" },
    status: { type: String, enum: ["Scheduled", "Active", "Completed", "Cancelled"], default: "Scheduled" },
    notes: { type: String, trim: true, maxlength: 2000 }
  },
  { timestamps: true }
);

staffShiftSchema.index({ staff: 1, startsAt: 1, endsAt: 1 });
staffShiftSchema.index({ status: 1, channel: 1 });
staffShiftSchema.pre("validate", function validateTimeRange(next) {
  if (this.startsAt && this.endsAt && this.startsAt >= this.endsAt) {
    this.invalidate("endsAt", "Shift end must be after shift start");
  }
  next();
});

export const StaffShift = mongoose.model("StaffShift", staffShiftSchema);
