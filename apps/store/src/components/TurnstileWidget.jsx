import { useEffect, useRef } from "react";

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";

export function TurnstileWidget({ onToken, resetKey = 0, compact = false }) {
  const containerRef = useRef(null);
  const widgetRef = useRef(null);

  useEffect(() => {
    if (!SITE_KEY) {
      onToken?.("");
      return undefined;
    }

    let active = true;
    const render = () => {
      if (!active || !containerRef.current || !window.turnstile) return;
      if (widgetRef.current !== null) window.turnstile.remove(widgetRef.current);
      widgetRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        theme: "auto",
        size: compact ? "compact" : "normal",
        callback: (token) => onToken?.(token),
        "expired-callback": () => onToken?.(""),
        "error-callback": () => onToken?.("")
      });
    };

    const existing = document.querySelector('script[data-premium-turnstile="true"]');
    if (window.turnstile) render();
    else if (existing) existing.addEventListener("load", render, { once: true });
    else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.premiumTurnstile = "true";
      script.addEventListener("load", render, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      active = false;
      if (widgetRef.current !== null && window.turnstile) window.turnstile.remove(widgetRef.current);
      widgetRef.current = null;
    };
  }, [compact, onToken, resetKey]);

  if (!SITE_KEY) return null;
  return <div className={`turnstile-slot ${compact ? "compact" : ""}`} ref={containerRef} />;
}
