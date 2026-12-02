import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function isPasswordChangedAfterToken(user, payload) {
  if (!user?.passwordChangedAt) return false;
  const changedAtSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
  const issuedAtSec = Number(payload?.iat || 0);
  return changedAtSec > issuedAtSec;
}

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  const bearerToken = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const token = bearerToken || req.cookies?.accessToken;

  if (!token) throw new ApiError(401, "Authentication required");

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  const user = await withPermissionProfile(User.findById(payload.sub).select("+passwordChangedAt"));

  if (!user || user.status !== "Active") throw new ApiError(401, "Account is not active");

  // Token invalidation: reject if password was changed after this token was issued (whole-second JWT iat aligned)
  if (isPasswordChangedAfterToken(user, payload)) {
    throw new ApiError(401, "Token is no longer valid — password was changed. Please sign in again.");
  }

  req.user = user;
  next();
});

export const optionalAuthenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  const bearerToken = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const token = bearerToken || req.cookies?.accessToken;

  if (!token) return next();

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await withPermissionProfile(User.findById(payload.sub).select("+passwordChangedAt"));
    if (user && user.status === "Active" && !isPasswordChangedAfterToken(user, payload)) req.user = user;
  } catch {
    req.user = undefined;
  }
  return next();
});

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

const _refreshSecret = env.JWT_REFRESH_SECRET || (() => {
  console.warn("[Auth] JWT_REFRESH_SECRET not set — using ephemeral secret (refresh tokens won't survive restart)");
  return crypto.randomBytes(64).toString("hex");
})();

export function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString()
    },
    _refreshSecret,
    { expiresIn: env.JWT_REFRESH_EXPIRES || "30d" }
  );
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, _refreshSecret);
}

function withPermissionProfile(query) {
  return query.populate("permissionProfile", "name permissions status");
}

