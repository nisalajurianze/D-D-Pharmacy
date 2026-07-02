import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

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

  // Token invalidation: reject if password was changed after this token was issued
  if (user.passwordChangedAt) {
    const issuedAt = new Date((payload.iat || 0) * 1000);
    if (user.passwordChangedAt > issuedAt) {
      throw new ApiError(401, "Token is no longer valid — password was changed. Please sign in again.");
    }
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
    const issuedAt = new Date((payload.iat || 0) * 1000);
    if (user && user.status === "Active" && (!user.passwordChangedAt || user.passwordChangedAt <= issuedAt)) req.user = user;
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

export function signRefreshToken(user) {
  const secret = env.JWT_REFRESH_SECRET || (env.JWT_SECRET + "_refresh");
  return jwt.sign(
    {
      sub: user._id.toString()
    },
    secret,
    { expiresIn: env.JWT_REFRESH_EXPIRES || "30d" }
  );
}

export function verifyRefreshToken(token) {
  const secret = env.JWT_REFRESH_SECRET || (env.JWT_SECRET + "_refresh");
  return jwt.verify(token, secret);
}

function withPermissionProfile(query) {
  return query.populate("permissionProfile", "name permissions status");
}
