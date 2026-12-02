import { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { api } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { GoogleSignIn } from "../components/GoogleSignIn.jsx";
import { TurnstileWidget } from "../components/TurnstileWidget.jsx";

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useAuth();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const showDemoCredentials = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === "true";
  const googleSignInEnabled = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
  const nextPath = location.state?.from || "/admin/dashboard";

  const finishLogin = useCallback(async (data) => {
    if (data.user.role === "Customer") {
      setError("This account does not have admin access.");
      return;
    }
    setUser(data.user);
    navigate(nextPath, { replace: true });
  }, [navigate, nextPath, setUser]);

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
          twoFactorCode: form.get("twoFactorCode") || undefined,
          turnstileToken: turnstileToken || undefined
        })
      });
      if (data.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setError("Enter your authenticator code or a recovery code.");
        setTurnstileToken("");
        setTurnstileResetKey((value) => value + 1);
        return;
      }
      await finishLogin(data);
    } catch (err) {
      setError(err.message || "Admin login failed");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  }

  const googleLogin = useCallback(async (credential) => {
    setError("");
    setSubmitting(true);
    try {
      const data = await api("/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential })
      });
      await finishLogin(data);
    } catch (err) {
      setError(err.message || "Google sign-in failed");
    } finally {
      setSubmitting(false);
    }
  }, [finishLogin]);

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <ShieldCheck size={34} />
        <span className="eyebrow">Secure Admin</span>
        <h1>Admin login</h1>
        {googleSignInEnabled && (
          <>
            <GoogleSignIn onCredential={googleLogin} />
            <div className="divider"><span>or</span></div>
          </>
        )}
        <label>Email<input name="email" type="email" placeholder="admin@example.com" defaultValue={showDemoCredentials ? "admin@pharmacy.test" : ""} required /></label>
        <label>Password<input name="password" type="password" placeholder="Admin password" defaultValue={showDemoCredentials ? "Admin@12345" : ""} required /></label>
        {requiresTwoFactor && <label>Authenticator or recovery code<input name="twoFactorCode" autoComplete="one-time-code" placeholder="6-digit code" required /></label>}
        <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />
        {showDemoCredentials && (
          <div className="demo-login-hint">
            <strong>Demo Super Admin</strong>
            <span>admin@pharmacy.test / Admin@12345</span>
          </div>
        )}
        {error && <div className="form-error">{error}</div>}
        <button className="button primary full" disabled={submitting}>{submitting ? "Signing in..." : "Sign in"}</button>
        <p>Backend auth uses hashed passwords, JWT/httpOnly cookie support, RBAC, rate limiting, and audit logs.</p>
      </form>
    </main>
  );
}
