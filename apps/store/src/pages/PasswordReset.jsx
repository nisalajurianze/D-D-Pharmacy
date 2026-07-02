import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { KeyRound, MailCheck, ShieldCheck } from "lucide-react";
import { api } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { TurnstileWidget } from "../components/TurnstileWidget.jsx";

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await api("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email, turnstileToken: turnstileToken || undefined })
      });
      setMessage(result?.message || "If that account exists, a reset email will be sent.");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } catch (err) {
      setError(err.message || "Password reset request failed");
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-layout">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-icon"><MailCheck size={34} /></div>
        <span className="eyebrow">Account Recovery</span>
        <h1>Reset your password</h1>
        <p>Enter the email connected to your pharmacy account. For privacy, the response is the same even if the email is not registered.</p>
        <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required /></label>
        <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} />
        {message && <div className="success-panel compact">{message}</div>}
        {error && <div className="form-error">{error}</div>}
        <button className="button primary full" disabled={loading}>{loading ? "Sending..." : "Send Reset Link"}</button>
        <Link className="text-button" to="/login">Back to sign in</Link>
      </form>
    </section>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const auth = useAuth();
  const token = useMemo(() => params.get("token") || "", [params]);
  const initialEmail = useMemo(() => params.get("email") || "", [params]);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const data = await api("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, email, password })
      });
      auth?.login?.(data.user);
      navigate("/profile", { replace: true });
    } catch (err) {
      setError(err.message || "Password reset failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-layout">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-icon"><KeyRound size={34} /></div>
        <span className="eyebrow">Secure Reset</span>
        <h1>Create a new password</h1>
        <p>Use a strong password. After reset, your old password tokens are invalidated by the backend.</p>
        {!token && <div className="form-error">Reset token is missing. Please request a new password reset email.</div>}
        <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        <label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength="8" required /></label>
        <label>Confirm password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength="8" required /></label>
        <div className="safe-note"><ShieldCheck size={16} /> Never share reset links. Pharmacy staff will not ask for your password.</div>
        {error && <div className="form-error">{error}</div>}
        <button className="button primary full" disabled={loading || !token}>{loading ? "Resetting..." : "Reset Password"}</button>
        <Link className="text-button" to="/login">Back to sign in</Link>
      </form>
    </section>
  );
}
