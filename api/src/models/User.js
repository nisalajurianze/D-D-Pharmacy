import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { PERMISSIONS, ROLE_PERMISSIONS } from "../constants/permissions.js";

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, maxlength: 60 },
    recipientName: { type: String, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 32 },
    line1: { type: String, trim: true, maxlength: 240 },
    line2: { type: String, trim: true, maxlength: 240 },
    city: { type: String, trim: true, maxlength: 120 },
    area: { type: String, trim: true, maxlength: 120 },
    mapLink: {
      type: String,
      trim: true,
      maxlength: 1000,
      validate: { validator: isSafeExternalUrl, message: "Map link must use https://" }
    },
    notes: { type: String, trim: true, maxlength: 500 },
    isDefault: { type: Boolean, default: false }
  },
  { _id: true }
);

const internalNoteSchema = new mongoose.Schema(
  {
    note: { type: String, trim: true, required: true, maxlength: 2000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

const activeSessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, select: false },
    deviceName: { type: String, trim: true, maxlength: 150, default: "Web Browser" },
    ip: { type: String, trim: true, maxlength: 60 },
    lastActiveAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 32 },
    phoneNormalized: { type: String, trim: true, maxlength: 32, select: false },
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["Super Admin", "Admin", "Pharmacist / Staff", "Customer"],
      default: "Customer"
    },
    permissions: [{ type: String, enum: Object.values(PERMISSIONS) }],
    permissionProfile: { type: mongoose.Schema.Types.ObjectId, ref: "Role" },
    status: {
      type: String,
      enum: ["Active", "Suspended", "Deactivated", "Pending Verification"],
      default: "Active"
    },
    avatar: {
      url: safeMediaUrlField(),
      publicId: { type: String, trim: true, maxlength: 300 }
    },
    addresses: {
      type: [addressSchema],
      validate: { validator: maxItems(20), message: "Address book cannot contain more than 20 entries" }
    },
    selectedBranch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" },
    crmSegments: {
      type: [{
        type: String,
        enum: ["VIP", "At Risk", "New", "High Value", "Regular"]
      }],
      validate: { validator: maxItems(5), message: "CRM segments cannot contain more than 5 entries" }
    },
    customerTags: {
      type: [{ type: String, lowercase: true, trim: true, maxlength: 60 }],
      validate: { validator: maxItems(50), message: "Customer tags cannot contain more than 50 entries" }
    },
    loyaltyPoints: { type: Number, default: 0, min: 0 },
    referralCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true, maxlength: 24 },
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    referralRewardedAt: Date,
    pushSubscriptions: {
      type: [{
        endpoint: { type: String, required: true, trim: true, maxlength: 2000 },
        expirationTime: Number,
        keys: {
          p256dh: { type: String, required: true, trim: true, maxlength: 500 },
          auth: { type: String, required: true, trim: true, maxlength: 500 }
        }
      }],
      validate: { validator: maxItems(10), message: "Push subscriptions cannot contain more than 10 entries" }
    },
    nativePushTokens: {
      type: [{
        token: { type: String, required: true, trim: true, maxlength: 4096 },
        platform: { type: String, required: true, enum: ["android"] },
        deviceName: { type: String, trim: true, maxlength: 120 },
        registeredAt: { type: Date, default: Date.now }
      }],
      select: false,
      validate: { validator: maxItems(10), message: "Native push token list cannot contain more than 10 entries" }
    },
    notificationPreferences: {
      order: { type: Boolean, default: true },
      prescription: { type: Boolean, default: true },
      payment: { type: Boolean, default: true },
      promotions: { type: Boolean, default: true },
      sound: { type: Boolean, default: false },
      vibration: { type: Boolean, default: true }
    },
    healthProfile: {
      allergies: {
        type: [{ type: String, trim: true, maxlength: 80 }],
        validate: { validator: maxItems(20), message: "Allergies cannot contain more than 20 entries" }
      },
      chronicConditions: {
        type: [{ type: String, trim: true, maxlength: 80 }],
        validate: { validator: maxItems(20), message: "Chronic conditions cannot contain more than 20 entries" }
      },
      notes: { type: String, trim: true, maxlength: 1000 }
    },
    emailVerifiedAt: Date,
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpiresAt: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    phoneLoginOtpHash: { type: String, select: false },
    phoneLoginOtpExpiresAt: { type: Date, select: false },
    phoneLoginOtpAttempts: { type: Number, default: 0, select: false },
    phoneLoginOtpSentAt: { type: Date, select: false },
    passwordChangedAt: { type: Date, select: false },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecretEncrypted: { type: String, select: false },
    twoFactorPendingSecretEncrypted: { type: String, select: false },
    twoFactorRecoveryCodeHashes: {
      type: [{ type: String, select: false, maxlength: 300 }],
      validate: { validator: maxItems(20), message: "Too many two-factor recovery codes" }
    },
    loginAttempts: { type: Number, default: 0, select: false },
    loginLockedUntil: { type: Date, select: false },
    authProviders: {
      googleId: { type: String, sparse: true, maxlength: 300 },
      passwordEnabled: { type: Boolean, default: true }
    },
    internalNotes: {
      type: [internalNoteSchema],
      validate: { validator: maxItems(200), message: "Internal notes cannot contain more than 200 entries" }
    },
    lastLoginAt: Date,
    refreshTokenHash: { type: String, select: false },
    activeSessions: {
      type: [activeSessionSchema],
      select: false,
      validate: { validator: maxItems(30), message: "Active sessions cannot exceed 30 entries" }
    }
  },
  { timestamps: true }
);

userSchema.index({ name: "text", email: "text", phone: "text" });
userSchema.index({ role: 1, status: 1 });
userSchema.index({ role: 1, crmSegments: 1, status: 1 });
userSchema.index({ phoneNormalized: 1, status: 1 });

userSchema.pre("validate", function normalizePhone(next) {
  this.phoneNormalized = normalizePhoneNumber(this.phone);
  return next();
});

userSchema.pre("save", async function hashPassword(next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  // Only set passwordChangedAt for existing users (password change),
  // not on initial registration — avoids race condition where
  // the token issued at registration is immediately invalidated.
  if (!this.isNew) {
    this.passwordChangedAt = new Date();
  }
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.effectivePermissions = function effectivePermissions() {
  const profile = this.permissionProfile;
  const profilePermissions = profile?.status === "Active" && Array.isArray(profile.permissions)
    ? profile.permissions
    : [];
  return [...new Set([...(ROLE_PERMISSIONS[this.role] || []), ...(this.permissions || []), ...profilePermissions])];
};

export const User = mongoose.model("User", userSchema);

export function normalizePhoneNumber(value) {
  const compact = String(value || "").replace(/[^\d+]/g, "");
  if (!compact) return "";
  return compact.startsWith("00") ? `+${compact.slice(2)}` : compact;
}

function safeMediaUrlField() {
  return {
    type: String,
    trim: true,
    maxlength: 2000,
    validate: { validator: (value) => !value || value.startsWith("/") || value.startsWith("https://"), message: "Media link must use an internal path or https://" }
  };
}

function isSafeExternalUrl(value) {
  return !value || value.startsWith("https://");
}

function maxItems(limit) {
  return (items) => !items || items.length <= limit;
}
