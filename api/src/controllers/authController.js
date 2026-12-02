import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { OAuth2Client } from "google-auth-library";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { generateSecret, generateURI, verify } from "otplib";
import { User, normalizePhoneNumber } from "../models/User.js";
import { AuditLog } from "../models/AuditLog.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../middleware/auth.js";
import { env } from "../config/env.js";
import { renderTemplate, createNotification } from "../services/notificationService.js";
import { sendSms } from "../services/smsService.js";

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID || undefined);
const permissionProfilePopulate = { path: "permissionProfile", select: "name permissions status" };

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().max(32).optional(),
    password: z.string().min(8).max(128),
    referralCode: z.string().trim().max(24).optional()
  }).strict()
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(128),
    twoFactorCode: z.string().trim().max(32).optional()
  }).strict()
});

export const requestPhoneLoginOtpSchema = z.object({
  body: z.object({
    phone: z.string().trim().min(5).max(32)
  }).strict()
});

export const verifyPhoneLoginOtpSchema = z.object({
  body: z.object({
    phone: z.string().trim().min(5).max(32),
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit SMS code"),
    twoFactorCode: z.string().trim().max(32).optional()
  }).strict()
});

export const verifyEmailSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(254),
    token: z.string().min(64).max(64)
  }).strict()
});

export const twoFactorCodeSchema = z.object({
  body: z.object({
    code: z.string().trim().min(6).max(32)
  }).strict()
});

export const disableTwoFactorSchema = z.object({
  body: z.object({
    password: z.string().min(1).max(128),
    code: z.string().trim().min(6).max(32)
  }).strict()
});

export const googleLoginSchema = z.object({
  body: z.object({
    credential: z.string().min(10).max(10_000)
  }).strict()
});

function attachNewSession(req, user, refreshToken) {
  const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  user.refreshTokenHash = hash;
  if (!user.activeSessions) user.activeSessions = [];
  const userAgent = req?.get?.("user-agent") || "Web Browser";
  let deviceName = "Web Browser";
  if (userAgent.includes("Edg/")) deviceName = "Microsoft Edge";
  else if (userAgent.includes("Chrome/")) deviceName = "Google Chrome";
  else if (userAgent.includes("Firefox/")) deviceName = "Mozilla Firefox";
  else if (userAgent.includes("Safari/")) deviceName = "Apple Safari";
  else if (userAgent.includes("Postman")) deviceName = "Postman Client";

  if (userAgent.includes("Windows")) deviceName += " (Windows)";
  else if (userAgent.includes("Macintosh") || userAgent.includes("Mac OS")) deviceName += " (macOS)";
  else if (userAgent.includes("Android")) deviceName += " (Android)";
  else if (userAgent.includes("iPhone") || userAgent.includes("iPad")) deviceName += " (iOS)";
  else if (userAgent.includes("Linux")) deviceName += " (Linux)";

  user.activeSessions.push({
    tokenHash: hash,
    deviceName,
    ip: req?.ip || "127.0.0.1",
    lastActiveAt: new Date()
  });
  if (user.activeSessions.length > 25) {
    user.activeSessions = user.activeSessions.slice(-25);
  }
}

function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie("accessToken", accessToken, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "none" : "lax",
    domain: env.COOKIE_DOMAIN || undefined,
    maxAge: tokenDurationMs(env.JWT_EXPIRES_IN, 15 * 60 * 1000)
  });

  if (refreshToken) {
    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: env.NODE_ENV === "production" ? "none" : "lax",
      domain: env.COOKIE_DOMAIN || undefined,
      maxAge: tokenDurationMs(env.JWT_REFRESH_EXPIRES, 30 * 24 * 60 * 60 * 1000)
    });
  }
}

function clearAuthCookies(res) {
  const cookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "none" : "lax",
    domain: env.COOKIE_DOMAIN || undefined
  };

  res.clearCookie("accessToken", cookieOptions);
  res.clearCookie("refreshToken", cookieOptions);
}

function tokenDurationMs(value, fallback) {
  const match = String(value || "").trim().match(/^(\d+)(ms|s|m|h|d)$/i);
  if (!match) return fallback;
  const factor = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2].toLowerCase()];
  const duration = Number(match[1]) * factor;
  return Number.isSafeInteger(duration) && duration > 0 ? duration : fallback;
}

async function getUserFromAccessCookie(req) {
  const token = req.cookies?.accessToken;
  if (!token) return null;

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("+passwordChangedAt").populate(permissionProfilePopulate);

    if (!user || user.status !== "Active") return null;

    if (user.passwordChangedAt) {
      const issuedAt = new Date((payload.iat || 0) * 1000);
      if (user.passwordChangedAt > issuedAt) return null;
    }

    return user;
  } catch {
    return null;
  }
}

export const register = asyncHandler(async (req, res) => {
  const existing = await User.findOne({ email: req.body.email.toLowerCase() });
  if (existing) throw new ApiError(409, "Email already registered");
  const referrer = req.body.referralCode
    ? await User.findOne({ referralCode: req.body.referralCode.trim().toUpperCase(), status: "Active" })
    : null;

  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    phone: req.body.phone,
    password: req.body.password,
    role: "Customer",
    referralCode: await generateReferralCode(req.body.name),
    referredBy: referrer?._id
  });

  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  attachNewSession(req, user, refreshToken);
  await user.save();

  setAuthCookies(res, token, refreshToken);
  await issueEmailVerification(user);

  res.status(201).json({
    success: true,
    data: {
      token,
      user: publicUser(user)
    }
  });
});

export const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() })
    .select("+password +loginAttempts +loginLockedUntil +twoFactorSecretEncrypted +twoFactorRecoveryCodeHashes +activeSessions")
    .populate(permissionProfilePopulate);
  if (user?.loginLockedUntil && user.loginLockedUntil > new Date()) {
    throw new ApiError(429, "Account temporarily locked after repeated sign-in failures. Try again later.");
  }
  if (!user || !(await user.comparePassword(req.body.password))) {
    if (user) await recordFailedLogin(user);
    throw new ApiError(401, "Invalid email or password");
  }
  if (user.status !== "Active") throw new ApiError(403, "Account is not active");
  if (user.twoFactorEnabled) {
    if (!req.body.twoFactorCode) {
      return res.status(202).json({ success: true, data: { requiresTwoFactor: true } });
    }
    if (!(await verifyTwoFactorCode(user, req.body.twoFactorCode))) {
      await recordFailedLogin(user);
      throw new ApiError(401, "Invalid two-factor authentication code");
    }
  }

  user.lastLoginAt = new Date();
  user.loginAttempts = 0;
  user.loginLockedUntil = undefined;
  await user.save();

  await AuditLog.create({
    actor: user._id,
    actionType: "login",
    targetType: "User",
    targetRecord: user._id.toString(),
    ip: req.ip,
    userAgent: req.get("user-agent")
  });

  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  attachNewSession(req, user, refreshToken);
  await user.save();

  setAuthCookies(res, token, refreshToken);
  res.json({ success: true, data: { token, user: publicUser(user) } });
});

export const requestPhoneLoginOtp = asyncHandler(async (req, res) => {
  assertPhoneOtpConfigured();
  const normalizedPhone = normalizePhoneNumber(req.body.phone);
  if (!normalizedPhone) throw new ApiError(400, "Enter a valid phone number");

  const user = await findSingleActiveCustomerByPhone(normalizedPhone, "+phoneLoginOtpSentAt +phoneLoginOtpHash +phoneLoginOtpExpiresAt +phoneLoginOtpAttempts");
  const genericResponse = { success: true, data: { requested: true, expiresInSeconds: 600 } };
  if (!user) return res.json(genericResponse);

  const lastSentAt = user.phoneLoginOtpSentAt?.getTime?.() || 0;
  if (Date.now() - lastSentAt < 60_000) return res.json(genericResponse);

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  user.phoneLoginOtpHash = hashPhoneOtp(normalizedPhone, code);
  user.phoneLoginOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
  user.phoneLoginOtpAttempts = 0;
  user.phoneLoginOtpSentAt = new Date();
  await user.save();

  try {
    const sms = await sendSms({
      to: user.phone,
      body: `Premium Pharmacy login code: ${code}. It expires in 10 minutes. Staff will never ask for this code.`
    });
    if (!sms.sent) throw new ApiError(503, "Phone login is not configured");
  } catch (error) {
    clearPhoneOtp(user);
    await user.save().catch(() => {});
    throw error;
  }

  await AuditLog.create({
    actor: user._id,
    actionType: "phone_otp_requested",
    targetType: "User",
    targetRecord: user._id.toString(),
    ip: req.ip,
    userAgent: req.get("user-agent")
  });

  return res.json(genericResponse);
});

export const verifyPhoneLoginOtp = asyncHandler(async (req, res) => {
  const normalizedPhone = normalizePhoneNumber(req.body.phone);
  if (!normalizedPhone) throw new ApiError(400, "Enter a valid phone number");

  const user = await findSingleActiveCustomerByPhone(
    normalizedPhone,
    "+phoneLoginOtpHash +phoneLoginOtpExpiresAt +phoneLoginOtpAttempts +loginAttempts +loginLockedUntil +twoFactorSecretEncrypted +twoFactorRecoveryCodeHashes +refreshTokenHash +activeSessions"
  );
  if (!user) throw new ApiError(401, "Invalid or expired phone login code");
  if (user.loginLockedUntil && user.loginLockedUntil > new Date()) {
    throw new ApiError(429, "Account temporarily locked after repeated sign-in failures. Try again later.");
  }
  if (!user.phoneLoginOtpHash || !user.phoneLoginOtpExpiresAt || user.phoneLoginOtpExpiresAt <= new Date()) {
    clearPhoneOtp(user);
    await user.save();
    throw new ApiError(401, "Invalid or expired phone login code");
  }

  const submittedOtpHash = hashPhoneOtp(normalizedPhone, req.body.code);
  const storedBuf = Buffer.from(String(user.phoneLoginOtpHash));
  const submittedBuf = Buffer.from(submittedOtpHash);
  const otpValid = storedBuf.length === submittedBuf.length && crypto.timingSafeEqual(storedBuf, submittedBuf);
  if (!otpValid) {
    user.phoneLoginOtpAttempts = (user.phoneLoginOtpAttempts || 0) + 1;
    if (user.phoneLoginOtpAttempts >= 5) clearPhoneOtp(user);
    await recordFailedLogin(user);
    throw new ApiError(401, "Invalid or expired phone login code");
  }

  if (user.twoFactorEnabled) {
    if (!req.body.twoFactorCode) {
      return res.status(202).json({ success: true, data: { requiresTwoFactor: true } });
    }
    if (!(await verifyTwoFactorCode(user, req.body.twoFactorCode))) {
      await recordFailedLogin(user);
      throw new ApiError(401, "Invalid two-factor authentication code");
    }
  }

  clearPhoneOtp(user);
  user.lastLoginAt = new Date();
  user.loginAttempts = 0;
  user.loginLockedUntil = undefined;
  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  attachNewSession(req, user, refreshToken);
  await user.save();

  await AuditLog.create({
    actor: user._id,
    actionType: "phone_otp_login",
    targetType: "User",
    targetRecord: user._id.toString(),
    ip: req.ip,
    userAgent: req.get("user-agent")
  });

  setAuthCookies(res, token, refreshToken);
  return res.json({ success: true, data: { token, user: publicUser(user) } });
});

export const googleLogin = asyncHandler(async (req, res) => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new ApiError(503, "Google sign-in is not configured");
  }

  const ticket = await googleClient.verifyIdToken({
    idToken: req.body.credential,
    audience: env.GOOGLE_CLIENT_ID
  });
  const payload = ticket.getPayload();
  if (!payload?.email || !payload.email_verified) {
    throw new ApiError(401, "Google account email is not verified");
  }

  let user = await User.findOne({
    $or: [{ email: payload.email.toLowerCase() }, { "authProviders.googleId": payload.sub }]
  }).select("+password +loginAttempts +loginLockedUntil +activeSessions").populate(permissionProfilePopulate);

  if (!user) {
    user = await User.create({
      name: payload.name || payload.email.split("@")[0],
      email: payload.email,
      password: crypto.randomBytes(32).toString("hex"),
      role: "Customer",
      emailVerifiedAt: new Date(),
      lastLoginAt: new Date(),
      avatar: payload.picture ? { url: payload.picture } : undefined,
      authProviders: {
        googleId: payload.sub,
        passwordEnabled: false
      }
    });
  } else {
    if (user.loginLockedUntil && user.loginLockedUntil > new Date()) {
      throw new ApiError(429, "Account temporarily locked after repeated sign-in failures. Try again later.");
    }
    if (user.status !== "Active") throw new ApiError(403, "Account is not active");
    user.authProviders = {
      googleId: payload.sub,
      passwordEnabled: user.authProviders?.passwordEnabled ?? true
    };
    if (!user.emailVerifiedAt) user.emailVerifiedAt = new Date();
    if (payload.picture && !user.avatar?.url) user.avatar = { url: payload.picture };
    user.lastLoginAt = new Date();
    user.loginAttempts = 0;
    user.loginLockedUntil = undefined;
    await user.save();
  }

  await AuditLog.create({
    actor: user._id,
    actionType: "google_login",
    targetType: "User",
    targetRecord: user._id.toString(),
    ip: req.ip,
    userAgent: req.get("user-agent")
  });

  const token = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  attachNewSession(req, user, refreshToken);
  await user.save();

  setAuthCookies(res, token, refreshToken);
  res.json({ success: true, data: { token, user: publicUser(user) } });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: publicUser(req.user) });
});

export const session = asyncHandler(async (req, res) => {
  const accessUser = await getUserFromAccessCookie(req);
  if (accessUser) {
    return res.json({ success: true, data: publicUser(accessUser) });
  }

  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    return res.json({ success: true, data: null });
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    clearAuthCookies(res);
    return res.json({ success: true, data: null });
  }

  const user = await User.findById(payload.sub).select("+refreshTokenHash +passwordChangedAt +activeSessions").populate(permissionProfilePopulate);
  if (!user || user.status !== "Active") {
    clearAuthCookies(res);
    return res.json({ success: true, data: null });
  }

  const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const hasSessionMatch = Array.isArray(user.activeSessions) && user.activeSessions.some((s) => s.tokenHash === hash);
  if (user.refreshTokenHash !== hash && !hasSessionMatch) {
    user.refreshTokenHash = undefined;
    await user.save();
    clearAuthCookies(res);
    return res.json({ success: true, data: null });
  }
  if (user.passwordChangedAt && Math.floor(user.passwordChangedAt.getTime() / 1000) > Number(payload.iat || 0)) {
    user.refreshTokenHash = undefined;
    user.activeSessions = [];
    await user.save();
    clearAuthCookies(res);
    return res.json({ success: true, data: null });
  }

  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);

  user.activeSessions = (user.activeSessions || []).filter((s) => s.tokenHash !== hash);
  attachNewSession(req, user, newRefreshToken);
  await user.save();

  setAuthCookies(res, newAccessToken, newRefreshToken);
  return res.json({ success: true, data: publicUser(user) });
});

export const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (refreshToken) {
    try {
      const payload = verifyRefreshToken(refreshToken);
      const refreshTokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
      await User.updateOne(
        { _id: payload.sub },
        {
          $pull: { activeSessions: { tokenHash: refreshTokenHash } },
          ...(req.cookies?.refreshToken ? {} : {})
        }
      );
      await User.updateOne(
        { _id: payload.sub, refreshTokenHash },
        { $unset: { refreshTokenHash: 1 } }
      );
    } catch {
      // Clearing browser cookies is still useful when the refresh token is invalid or expired.
    }
  } else if (req.user?._id) {
    await User.updateOne({ _id: req.user._id }, { $unset: { refreshTokenHash: 1 } });
  }

  clearAuthCookies(res);
  res.json({ success: true, data: null });
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email().max(254)
  }).strict()
});

export async function issuePasswordReset(
  user,
  { actor, ip, userAgent, actionType = "forgot_password" } = {}
) {
  const resetToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
  const resetUrl = `${env.STORE_CLIENT_URL}/reset-password?token=${resetToken}&email=${encodeURIComponent(user.email)}`;

  user.passwordResetTokenHash = tokenHash;
  user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await user.save();

  const template = await renderTemplate("password_reset", {
    name: user.name,
    resetUrl
  });

  await createNotification({
    recipient: user._id,
    audience: "Customer",
    type: "password_reset",
    title: template?.subject || "Password Reset",
    message: template?.body || "Use the secure link below to reset your password. The link expires in one hour.",
    link: resetUrl,
    email: user.email
  });

  await AuditLog.create({
    actor: actor || user._id,
    actionType,
    targetType: "User",
    targetRecord: user._id.toString(),
    ip,
    userAgent
  });
}

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() });
  
  if (user) {
    await issuePasswordReset(user, {
      ip: req.ip,
      userAgent: req.get("user-agent")
    });
  }
  
  res.json({
    success: true,
    message: "If that account exists, a password reset email will be sent."
  });
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().min(64).max(64),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128)
  }).strict()
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, email, password } = req.body;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  
  const user = await User.findOne({
    email: email.toLowerCase(),
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() }
  }).select("+passwordResetTokenHash +passwordResetExpiresAt +activeSessions").populate(permissionProfilePopulate);
  
  if (!user) throw new ApiError(400, "Invalid or expired reset token");
  
  user.password = password;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();
  
  await AuditLog.create({
    actor: user._id,
    actionType: "reset_password",
    targetType: "User",
    targetRecord: user._id.toString(),
    ip: req.ip,
    userAgent: req.get("user-agent")
  });
  
  const token_jwt = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  attachNewSession(req, user, refreshToken);
  await user.save();

  setAuthCookies(res, token_jwt, refreshToken);
  res.json({ success: true, data: { token: token_jwt, user: publicUser(user) } });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const tokenHash = crypto.createHash("sha256").update(req.body.token).digest("hex");
  const user = await User.findOne({
    email: req.body.email.toLowerCase(),
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: { $gt: new Date() }
  }).select("+emailVerificationTokenHash +emailVerificationExpiresAt").populate(permissionProfilePopulate);
  if (!user) throw new ApiError(400, "Invalid or expired email verification link");

  user.emailVerifiedAt = new Date();
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpiresAt = undefined;
  await user.save();
  res.json({ success: true, data: { user: publicUser(user) } });
});

export const resendEmailVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, "User not found");
  if (user.emailVerifiedAt) return res.json({ success: true, data: { emailVerified: true } });
  await issueEmailVerification(user);
  res.json({ success: true, data: { emailVerified: false } });
});

export const beginTwoFactorEnrollment = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+twoFactorPendingSecretEncrypted").populate(permissionProfilePopulate);
  if (!user) throw new ApiError(404, "User not found");
  const secret = generateSecret();
  user.twoFactorPendingSecretEncrypted = encryptSecret(secret);
  await user.save();
  const uri = generateURI({ issuer: "Premium Pharmacy", label: user.email, secret });
  const qrDataUrl = await QRCode.toDataURL(uri);
  res.json({ success: true, data: { secret, qrDataUrl } });
});

export const confirmTwoFactorEnrollment = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+twoFactorPendingSecretEncrypted").populate(permissionProfilePopulate);
  if (!user?.twoFactorPendingSecretEncrypted) throw new ApiError(400, "Start two-factor enrollment first");
  const secret = decryptSecret(user.twoFactorPendingSecretEncrypted);
  const result = await verify({ secret, token: req.body.code });
  if (!result.valid) throw new ApiError(400, "Invalid authenticator code");

  const recoveryCodes = Array.from({ length: 8 }, () => `${crypto.randomBytes(3).toString("hex")}-${crypto.randomBytes(3).toString("hex")}`.toUpperCase());
  user.twoFactorEnabled = true;
  user.twoFactorSecretEncrypted = encryptSecret(secret);
  user.twoFactorPendingSecretEncrypted = undefined;
  user.twoFactorRecoveryCodeHashes = await Promise.all(recoveryCodes.map((code) => bcrypt.hash(normalizeRecoveryCode(code), 10)));
  await user.save();
  res.json({ success: true, data: { recoveryCodes, user: publicUser(user) } });
});

export const disableTwoFactor = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id)
    .select("+password +twoFactorSecretEncrypted +twoFactorRecoveryCodeHashes")
    .populate(permissionProfilePopulate);
  if (!user) throw new ApiError(404, "User not found");
  if (!(await user.comparePassword(req.body.password))) throw new ApiError(401, "Current password is incorrect");
  if (user.twoFactorEnabled && !(await verifyTwoFactorCode(user, req.body.code))) {
    throw new ApiError(401, "Invalid two-factor authentication code");
  }
  user.twoFactorEnabled = false;
  user.twoFactorSecretEncrypted = undefined;
  user.twoFactorPendingSecretEncrypted = undefined;
  user.twoFactorRecoveryCodeHashes = [];
  await user.save();
  res.json({ success: true, data: { user: publicUser(user) } });
});

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    permissions: user.effectivePermissions?.() || user.permissions || [],
    permissionProfile: user.permissionProfile,
    status: user.status,
    avatar: user.avatar,
    addresses: user.addresses,
    loyaltyPoints: user.loyaltyPoints,
    referralCode: user.referralCode,
    referredBy: user.referredBy,
    twoFactorEnabled: user.twoFactorEnabled,
    emailVerified: Boolean(user.emailVerifiedAt),
    selectedBranch: user.selectedBranch,
    crmSegments: user.crmSegments || []
  };
}

async function issueEmailVerification(user) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  user.emailVerificationTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();
  const verifyUrl = `${env.STORE_CLIENT_URL}/verify-email?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
  await createNotification({
    recipient: user._id,
    audience: "Customer",
    type: "email_verification",
    title: "Verify your Premium Pharmacy email",
    message: "Verify your email before placing an account checkout order.",
    link: verifyUrl,
    email: user.email
  });
}

async function recordFailedLogin(user) {
  user.loginAttempts = (user.loginAttempts || 0) + 1;
  if (user.loginAttempts >= 5) {
    const lockMs = Math.min(15 * 60 * 1000, 30 * 1000 * (2 ** Math.min(user.loginAttempts - 5, 5)));
    user.loginLockedUntil = new Date(Date.now() + lockMs);
  }
  await user.save();
}

function assertPhoneOtpConfigured() {
  if (env.SMS_PROVIDER !== "twilio" || !env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.SMS_FROM) {
    throw new ApiError(503, "Phone OTP login is not configured");
  }
}

async function findSingleActiveCustomerByPhone(normalizedPhone, select = "") {
  const users = await User.find({
    phoneNormalized: normalizedPhone,
    role: "Customer",
    status: "Active"
  }).select(select).populate(permissionProfilePopulate).limit(2);
  return users.length === 1 ? users[0] : null;
}

function hashPhoneOtp(normalizedPhone, code) {
  return crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`${normalizedPhone}:${String(code).trim()}`)
    .digest("hex");
}

function clearPhoneOtp(user) {
  user.phoneLoginOtpHash = undefined;
  user.phoneLoginOtpExpiresAt = undefined;
  user.phoneLoginOtpAttempts = 0;
  user.phoneLoginOtpSentAt = undefined;
}

async function verifyTwoFactorCode(user, code) {
  const normalized = String(code || "").trim();
  if (/^\d{6}$/.test(normalized) && user.twoFactorSecretEncrypted) {
    const result = await verify({ secret: decryptSecret(user.twoFactorSecretEncrypted), token: normalized });
    if (result.valid) return true;
  }
  const recoveryCode = normalizeRecoveryCode(normalized);
  for (let index = 0; index < (user.twoFactorRecoveryCodeHashes || []).length; index += 1) {
    if (await bcrypt.compare(recoveryCode, user.twoFactorRecoveryCodeHashes[index])) {
      user.twoFactorRecoveryCodeHashes.splice(index, 1);
      return true;
    }
  }
  return false;
}

function normalizeRecoveryCode(code) {
  return String(code || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
}

function encryptSecret(value) {
  const key = crypto.createHash("sha256").update(env.JWT_SECRET).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  return [iv.toString("hex"), cipher.getAuthTag().toString("hex"), encrypted.toString("hex")].join(".");
}

function decryptSecret(value) {
  const [iv, tag, encrypted] = String(value).split(".");
  const key = crypto.createHash("sha256").update(env.JWT_SECRET).digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "hex"));
  decipher.setAuthTag(Buffer.from(tag, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "hex")), decipher.final()]).toString("utf8");
}

async function generateReferralCode(name = "PHARM") {
  const base = String(name)
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 5)
    .toUpperCase() || "PHARM";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = `${base}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    // eslint-disable-next-line no-await-in-loop
    const exists = await User.exists({ referralCode: code });
    if (!exists) return code;
  }
  return `PH${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

export const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    throw new ApiError(401, "Refresh token required");
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const user = await User.findById(payload.sub).select("+refreshTokenHash +passwordChangedAt +activeSessions").populate(permissionProfilePopulate);
  if (!user || user.status !== "Active") {
    throw new ApiError(401, "Account is suspended or invalid");
  }

  const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const hasSessionMatch = Array.isArray(user.activeSessions) && user.activeSessions.some((s) => s.tokenHash === hash);
  if (user.refreshTokenHash !== hash && !hasSessionMatch) {
    // Invalidate session on potential reuse
    user.refreshTokenHash = undefined;
    user.activeSessions = [];
    await user.save();
    clearAuthCookies(res);
    throw new ApiError(401, "Session expired due to token reuse detection");
  }
  if (user.passwordChangedAt && Math.floor(user.passwordChangedAt.getTime() / 1000) > Number(payload.iat || 0)) {
    user.refreshTokenHash = undefined;
    user.activeSessions = [];
    await user.save();
    clearAuthCookies(res);
    throw new ApiError(401, "Session expired because the password was changed");
  }

  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);

  user.activeSessions = (user.activeSessions || []).filter((s) => s.tokenHash !== hash);
  attachNewSession(req, user, newRefreshToken);
  await user.save();

  setAuthCookies(res, newAccessToken, newRefreshToken);

  res.json({
    success: true,
    data: {
      token: newAccessToken,
      user: publicUser(user)
    }
  });
});
