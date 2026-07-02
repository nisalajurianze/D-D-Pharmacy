import { useEffect, useRef, useState } from "react";

export function GoogleSignIn({ onCredential, label = "Continue with Google" }) {
  const buttonRef = useRef(null);
  const [ready, setReady] = useState(false);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) return undefined;

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    const script = existing || document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setReady(true);
    if (!existing) document.head.appendChild(script);
    else setReady(Boolean(window.google?.accounts?.id));

    return undefined;
  }, [clientId]);

  useEffect(() => {
    if (!clientId || !ready || !buttonRef.current || !window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => onCredential?.(response.credential)
    });
    window.google.accounts.id.renderButton(buttonRef.current, {
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      width: buttonRef.current.offsetWidth || 320
    });
  }, [clientId, ready, onCredential]);

  if (!clientId) {
    return <div className="safe-note">Google sign-in is ready. Add VITE_GOOGLE_CLIENT_ID to enable the live button.</div>;
  }

  return (
    <div className="google-slot" aria-label={label}>
      <div ref={buttonRef} />
    </div>
  );
}
