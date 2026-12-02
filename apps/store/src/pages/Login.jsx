import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, Eye, EyeOff, Check, X, Mail, Lock, User, Phone, UserPlus, KeyRound, ClipboardCheck } from "lucide-react";
import { api } from "../lib/api.js";
import { GoogleSignIn } from "../components/GoogleSignIn.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { TurnstileWidget } from "../components/TurnstileWidget.jsx";

export function Login() {
  const navigate = useNavigate();
  const auth = useAuth();
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [loginMethod, setLoginMethod] = useState("password");
  const googleSignInEnabled = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
  const [phoneOtpStep, setPhoneOtpStep] = useState("request");
  const [phoneOtpPhone, setPhoneOtpPhone] = useState("");
  const [phoneOtpCode, setPhoneOtpCode] = useState("");
  const [phoneOtpTwoFactor, setPhoneOtpTwoFactor] = useState("");
  const [phoneOtpRequiresTwoFactor, setPhoneOtpRequiresTwoFactor] = useState(false);
  const [phoneOtpNotice, setPhoneOtpNotice] = useState("");
  const [phoneOtpLoading, setPhoneOtpLoading] = useState(false);

  // Password Validation Criteria
  const criteria = [
    { label: "Minimum 8 characters", valid: password.length >= 8 },
    { label: "At least one uppercase letter (A-Z)", valid: /[A-Z]/.test(password) },
    { label: "At least one lowercase letter (a-z)", valid: /[a-z]/.test(password) },
    { label: "At least one number (0-9)", valid: /[0-9]/.test(password) },
    { label: "At least one special character (@$!%*?&)", valid: /[^A-Za-z0-9]/.test(password) },
  ];

  const metCount = criteria.filter((c) => c.valid).length;
  let strengthLabel = "";
  let strengthColor = "var(--muted)";
  let strengthPercent = "0%";

  if (password.length > 0) {
    if (metCount <= 2) {
      strengthLabel = "Weak";
      strengthColor = "var(--danger)";
      strengthPercent = "33%";
    } else if (metCount <= 4) {
      strengthLabel = "Medium";
      strengthColor = "var(--warn)";
      strengthPercent = "66%";
    } else {
      strengthLabel = "Strong";
      strengthColor = "var(--green)";
      strengthPercent = "100%";
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      name: form.get("name"),
      email: form.get("email"),
      phone: form.get("phone"),
      password: password,
      twoFactorCode: form.get("twoFactorCode") || undefined,
      turnstileToken: turnstileToken || undefined
    };

    try {
      const data = await api(mode === "login" ? "/auth/login" : "/auth/register", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      if (data.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setError("Enter the current authenticator code or one recovery code.");
        setTurnstileToken("");
        setTurnstileResetKey((value) => value + 1);
        return;
      }
      auth?.login?.(data.user);
      navigate("/profile");
    } catch (err) {
      setError(err.message || "Sign-in failed");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    }
  }

  async function googleLogin(credential) {
    setError("");
    setRequiresTwoFactor(false);
    try {
      const data = await api("/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential })
      });
      auth?.login?.(data.user);
      navigate("/profile");
    } catch (err) {
      setError(err.message || "Google sign-in failed");
    }
  }

  async function requestPhoneOtp(event) {
    event.preventDefault();
    setError("");
    setPhoneOtpNotice("");
    setPhoneOtpLoading(true);
    try {
      await api("/auth/phone-otp/request", {
        method: "POST",
        body: JSON.stringify({ phone: phoneOtpPhone, turnstileToken: turnstileToken || undefined })
      });
      setPhoneOtpStep("verify");
      setPhoneOtpNotice("If that customer phone exists, we sent a 6-digit login code.");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } catch (err) {
      setError(err.message || "Phone login is unavailable");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } finally {
      setPhoneOtpLoading(false);
    }
  }

  async function verifyPhoneOtp(event) {
    event.preventDefault();
    setError("");
    setPhoneOtpNotice("");
    setPhoneOtpLoading(true);
    try {
      const data = await api("/auth/phone-otp/verify", {
        method: "POST",
        body: JSON.stringify({
          phone: phoneOtpPhone,
          code: phoneOtpCode,
          twoFactorCode: phoneOtpTwoFactor || undefined,
          turnstileToken: turnstileToken || undefined
        })
      });
      if (data.requiresTwoFactor) {
        setPhoneOtpRequiresTwoFactor(true);
        setPhoneOtpNotice("Enter your authenticator code or one recovery code to finish phone login.");
        setTurnstileToken("");
        setTurnstileResetKey((value) => value + 1);
        return;
      }
      auth?.login?.(data.user);
      navigate("/profile");
    } catch (err) {
      setError(err.message || "Phone code verification failed");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } finally {
      setPhoneOtpLoading(false);
    }
  }

  function switchLoginMethod(method) {
    setLoginMethod(method);
    setRequiresTwoFactor(false);
    setPhoneOtpStep("request");
    setPhoneOtpCode("");
    setPhoneOtpTwoFactor("");
    setPhoneOtpRequiresTwoFactor(false);
    setPhoneOtpNotice("");
    setTurnstileToken("");
    setTurnstileResetKey((value) => value + 1);
    setError("");
  }

  function handleModeToggle() {
    setMode((value) => (value === "login" ? "register" : "login"));
    setPassword("");
    setShowPassword(false);
    setRequiresTwoFactor(false);
    setLoginMethod("password");
    setPhoneOtpStep("request");
    setPhoneOtpPhone("");
    setPhoneOtpCode("");
    setPhoneOtpTwoFactor("");
    setPhoneOtpRequiresTwoFactor(false);
    setPhoneOtpNotice("");
    setTurnstileToken("");
    setTurnstileResetKey((value) => value + 1);
    setError("");
  }

  return (
    <section className="auth-layout">
      <div className="auth-card">
        <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--accent)', marginBottom: '16px' }}>
          <ShieldCheck size={42} className="spin-slow" />
        </div>
        <span className="eyebrow" style={{ textAlign: 'center', display: 'block', marginInline: 'auto' }}>
          Secure Account
        </span>
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p style={{ textAlign: 'center', marginBottom: '24px' }}>
          Use your account to save addresses, view orders, upload prescriptions, and receive verified bill updates.
        </p>

        {mode === "login" && (
          <div className="auth-method-tabs" role="tablist" aria-label="Login method">
            <button className={loginMethod === "password" ? "active" : ""} type="button" onClick={() => switchLoginMethod("password")}>
              <Mail size={16} /> Email
            </button>
            <button className={loginMethod === "phone" ? "active" : ""} type="button" onClick={() => switchLoginMethod("phone")}>
              <Phone size={16} /> Phone code
            </button>
          </div>
        )}

        {mode === "login" && loginMethod === "phone" ? (
          <form className="form-fields" onSubmit={phoneOtpStep === "request" ? requestPhoneOtp : verifyPhoneOtp}>
            <label>
              Phone
              <div className="input-wrapper">
                <Phone className="input-icon" size={18} />
                <input value={phoneOtpPhone} onChange={(event) => setPhoneOtpPhone(event.target.value)} type="tel" autoComplete="tel" required placeholder="+94..." />
              </div>
            </label>
            {phoneOtpStep === "verify" && (
              <label>
                SMS code
                <div className="input-wrapper">
                  <KeyRound className="input-icon" size={18} />
                  <input value={phoneOtpCode} onChange={(event) => setPhoneOtpCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required placeholder="6-digit code" />
                </div>
              </label>
            )}
            {phoneOtpRequiresTwoFactor && (
              <label>
                Authenticator or recovery code
                <div className="input-wrapper">
                  <KeyRound className="input-icon" size={18} />
                  <input value={phoneOtpTwoFactor} onChange={(event) => setPhoneOtpTwoFactor(event.target.value)} autoComplete="one-time-code" placeholder="6-digit code" required />
                </div>
              </label>
            )}
            <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />
            {phoneOtpNotice && <div className="auth-notice">{phoneOtpNotice}</div>}
            {error && <div className="form-error">{error}</div>}
            <button className="button primary full" disabled={phoneOtpLoading} style={{ marginTop: '8px' }}>
              {phoneOtpLoading ? "Checking..." : phoneOtpStep === "request" ? "Send Login Code" : "Verify Code"}
            </button>
            {phoneOtpStep === "verify" && (
              <button className="button ghost full" type="button" onClick={() => switchLoginMethod("phone")}>
                Use another number
              </button>
            )}
          </form>
        ) : (
          <form className="form-fields" onSubmit={submit}>
            {mode === "register" && (
              <>
                <label>
                  Name
                  <div className="input-wrapper">
                    <User className="input-icon" size={18} />
                    <input name="name" required placeholder="Your name" />
                  </div>
                </label>
                <label>
                  Phone
                  <div className="input-wrapper">
                    <Phone className="input-icon" size={18} />
                    <input name="phone" placeholder="Phone number" />
                  </div>
                </label>
              </>
            )}
            <label>
              Email
              <div className="input-wrapper">
                <Mail className="input-icon" size={18} />
                <input name="email" type="email" required placeholder="you@example.com" />
              </div>
            </label>

            {mode === "login" && requiresTwoFactor && (
              <label>
                Authenticator or recovery code
                <div className="input-wrapper">
                  <KeyRound className="input-icon" size={18} />
                  <input name="twoFactorCode" autoComplete="one-time-code" placeholder="6-digit code" required />
                </div>
              </label>
            )}
            <label>
              Password
              <div className="input-wrapper">
                <Lock className="input-icon" size={18} />
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "login" ? "Enter password" : "Minimum 8 characters"}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            {mode === "register" && password.length > 0 && (
              <div className="password-strength-container">
                <div className="password-strength-header">
                  <span>Password Security:</span>
                  <span className="password-strength-label" style={{ color: strengthColor }}>
                    {strengthLabel}
                  </span>
                </div>
                <div className="password-strength-bar-bg">
                  <div
                    className="password-strength-bar"
                    style={{
                      width: strengthPercent,
                      backgroundColor: strengthColor,
                    }}
                  />
                </div>
                <div className="password-criteria-list">
                  {criteria.map((c, i) => (
                    <div
                      key={i}
                      className={`password-criteria-item ${c.valid ? "valid" : ""}`}
                    >
                      {c.valid ? (
                        <Check size={13} strokeWidth={3} />
                      ) : (
                        <X size={13} strokeWidth={3} style={{ opacity: 0.5 }} />
                      )}
                      <span>{c.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />
            {error && <div className="form-error">{error}</div>}
            <button className="button primary full" style={{ marginTop: '8px' }}>
              {mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
        )}

        {googleSignInEnabled && (
          <div className="auth-social-after">
            <div className="divider"><span>or</span></div>
            <GoogleSignIn onCredential={googleLogin} />
          </div>
        )}

        <div className="auth-footer">
          <button className="auth-mode-toggle" type="button" onClick={handleModeToggle}>
            <span className="auth-action-icon">
              <UserPlus size={17} />
            </span>
            <span>{mode === "login" ? "Create a new account" : "Already have an account? Sign in"}</span>
          </button>
          <div className="auth-secondary-links">
            {mode === "login" && (
              <Link className="auth-footer-link auth-footer-link-forgot" to="/forgot-password">
                <KeyRound size={16} />
                <span>Forgot password?</span>
              </Link>
            )}
            <Link className="auth-footer-link rx" to="/prescription">
              <ClipboardCheck size={16} />
              <span>Upload prescription for pharmacist review</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
