import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle, Loader2, MailCheck, XCircle } from "lucide-react";
import { api } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";

export function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const { updateUser, user } = useAuth();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Verifying your email...");
  const attemptedKeyRef = useRef("");

  useEffect(() => {
    const token = searchParams.get("token");
    const email = searchParams.get("email");
    if (!token || !email) {
      setStatus("error");
      setMessage("This verification link is incomplete.");
      return;
    }
    const key = `${token}:${email}`;
    if (attemptedKeyRef.current === key) return;
    attemptedKeyRef.current = key;

    let active = true;
    api("/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token, email })
    }).then((data) => {
      if (!active) return;
      updateUser?.({ ...(user || {}), ...(data?.user || {}), emailVerified: true });
      setStatus("success");
      setMessage("Your email is verified. Checkout is now enabled for your account.");
    }).catch((error) => {
      if (!active) return;
      setStatus("error");
      setMessage(error.message || "Unable to verify this email link.");
    });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const Icon = status === "loading" ? Loader2 : status === "success" ? CheckCircle : XCircle;
  return (
    <section className="page section-shell narrow">
      <div className="form-card email-verify-card">
        <Icon className={status === "loading" ? "spin" : ""} size={34} />
        <span className="eyebrow"><MailCheck size={15} /> Email Security</span>
        <h1>{status === "success" ? "Email verified" : status === "error" ? "Verification issue" : "Checking your link"}</h1>
        <p>{message}</p>
        <Link className="button primary" to={status === "success" ? "/shop" : "/profile"}>{status === "success" ? "Continue shopping" : "Open profile settings"}</Link>
      </div>
    </section>
  );
}
