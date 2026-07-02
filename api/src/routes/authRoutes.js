import { Router } from "express";
import { beginTwoFactorEnrollment, confirmTwoFactorEnrollment, disableTwoFactor, disableTwoFactorSchema, forgotPassword, forgotPasswordSchema, googleLogin, googleLoginSchema, login, loginSchema, logout, me, register, registerSchema, requestPhoneLoginOtp, requestPhoneLoginOtpSchema, resendEmailVerification, resetPassword, resetPasswordSchema, refresh, session, twoFactorCodeSchema, verifyEmail, verifyEmailSchema, verifyPhoneLoginOtp, verifyPhoneLoginOtpSchema } from "../controllers/authController.js";
import { authenticate, optionalAuthenticate } from "../middleware/auth.js";
import { sensitiveRateLimiter } from "../middleware/security.js";
import { verifyTurnstile } from "../middleware/turnstile.js";
import { validate } from "../middleware/validate.js";

export const authRoutes = Router();

authRoutes.post("/register", sensitiveRateLimiter, verifyTurnstile, validate(registerSchema), register);
authRoutes.post("/login", sensitiveRateLimiter, verifyTurnstile, validate(loginSchema), login);
authRoutes.post("/phone-otp/request", sensitiveRateLimiter, verifyTurnstile, validate(requestPhoneLoginOtpSchema), requestPhoneLoginOtp);
authRoutes.post("/phone-otp/verify", sensitiveRateLimiter, verifyTurnstile, validate(verifyPhoneLoginOtpSchema), verifyPhoneLoginOtp);
authRoutes.post("/google", sensitiveRateLimiter, validate(googleLoginSchema), googleLogin);
authRoutes.post("/forgot-password", sensitiveRateLimiter, verifyTurnstile, validate(forgotPasswordSchema), forgotPassword);
authRoutes.post("/reset-password", sensitiveRateLimiter, validate(resetPasswordSchema), resetPassword);
authRoutes.post("/verify-email", sensitiveRateLimiter, validate(verifyEmailSchema), verifyEmail);
authRoutes.post("/session", session);
authRoutes.post("/refresh", sensitiveRateLimiter, refresh);
authRoutes.get("/me", authenticate, me);
authRoutes.post("/resend-verification", authenticate, sensitiveRateLimiter, resendEmailVerification);
authRoutes.post("/2fa/enroll", authenticate, sensitiveRateLimiter, beginTwoFactorEnrollment);
authRoutes.post("/2fa/confirm", authenticate, sensitiveRateLimiter, validate(twoFactorCodeSchema), confirmTwoFactorEnrollment);
authRoutes.post("/2fa/disable", authenticate, sensitiveRateLimiter, validate(disableTwoFactorSchema), disableTwoFactor);
authRoutes.post("/logout", optionalAuthenticate, logout);
