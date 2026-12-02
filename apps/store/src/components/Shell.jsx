import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { WifiOff } from "lucide-react";
import { Navbar } from "./Navbar.jsx";
import { Footer } from "./Footer.jsx";
import { FloatingChatbot } from "./FloatingChatbot.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { api } from "../lib/api.js";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
const SITE_URL = (import.meta.env.VITE_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "https://your-store.vercel.app")).replace(/\/$/, "");
const ADMIN_ROLES = ["Super Admin", "Admin", "Pharmacist / Staff"];

function setMeta(attribute, key, content) {
  let tag = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function setCanonical(pathname) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", `${SITE_URL}${pathname === "/" ? "" : pathname}`);
}

export function Shell() {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const showToastRef = useRef(showToast);
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const hideFloatingChatbot = ["/login", "/forgot-password", "/reset-password"].some((path) => location.pathname.startsWith(path));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  useEffect(() => {
    const path = location.pathname;
    let title = "Premium Pharmacy";
    let description = "Premium mobile-first pharmacy store with secure prescription uploads, pharmacist review, fast delivery, and customer support.";
    if (path === "/") {
      title = "Premium Pharmacy | Your Trusted Healthcare Partner";
    } else if (path === "/shop") {
      title = "Shop Premium Medicines & Healthcare Products | Premium Pharmacy";
      description = "Browse medicines, wellness products, personal care, baby care, first aid, and special pharmacy offers.";
    } else if (path === "/cart") {
      title = "Your Shopping Cart | Premium Pharmacy";
      description = "Review selected pharmacy products before secure checkout.";
    } else if (path === "/checkout") {
      title = "Secure Checkout | Premium Pharmacy";
      description = "Choose delivery or store pickup and submit payment securely.";
    } else if (path.startsWith("/prescription")) {
      title = "Upload & Manage Prescriptions | Premium Pharmacy";
      description = "Upload prescriptions securely for pharmacist/admin review. Prescription medicine is never auto-approved.";
    } else if (path === "/profile") {
      title = "Your Account Profile | Premium Pharmacy";
    } else if (path === "/wishlist") {
      title = "Your Wishlist | Premium Pharmacy";
    } else if (path === "/orders") {
      title = "Your Orders | Premium Pharmacy";
    } else {
      const parts = path.split("/").filter(Boolean);
      if (parts.length > 0) {
        const formatted = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).replace(/-/g, " ")).join(" - ");
        title = `${formatted} | Premium Pharmacy`;
      }
    }
    document.title = title;
    setMeta("name", "description", description);
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description);
    setMeta("property", "og:type", "website");
    setCanonical(path);
  }, [location.pathname]);

  useEffect(() => {
    if (!isAuthenticated) return;

    let eventSource;
    let retryTimeout;
    let closed = false;
    let retryAttempt = 0;

    function scheduleReconnect(err) {
      if (closed) return;
      console.warn("SSE connection will retry:", err);
      if (eventSource) eventSource.close();
      retryAttempt += 1;
      const retryDelay = Math.min(30000, 2000 * (2 ** Math.min(retryAttempt, 4)));
      retryTimeout = setTimeout(connect, retryDelay);
    }

    async function connect() {
      if (closed) return;
      if (eventSource) eventSource.close();
      try {
        const session = await api("/auth/session", { method: "POST" });
        if (!session || closed) return;
      } catch (err) {
        scheduleReconnect(err);
        return;
      }
      const path = ADMIN_ROLES.includes(user?.role) ? "/admin/notifications/stream" : "/customer/notifications/stream";
      eventSource = new EventSource(`${API_BASE_URL}${path}`, { withCredentials: true });

      eventSource.onopen = () => {
        retryAttempt = 0;
      };

      eventSource.onmessage = (event) => {
        try {
          const notification = JSON.parse(event.data);
          if (notification.type === "ping") return;
          showToastRef.current?.(
            notification.title
              ? `${notification.title}: ${notification.message || ""}`
              : (notification.message || "New notification received"),
            "info"
          );
        } catch (err) {
          console.error("Failed to parse SSE message:", err);
        }
      };

      eventSource.onerror = (err) => {
        scheduleReconnect(err);
      };
    }

    connect();

    return () => {
      closed = true;
      if (eventSource) eventSource.close();
      if (retryTimeout) clearTimeout(retryTimeout);
    };
  }, [isAuthenticated, user?.role]);

  return (
    <>
      {!isOnline && (
        <aside className="offline-network-banner" role="alert" style={{ background: "#dc2626", color: "#ffffff", padding: "10px 16px", textAlign: "center", fontSize: "0.85rem", fontWeight: 750, position: "sticky", top: 0, zIndex: 99999, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", boxShadow: "0 2px 10px rgba(0,0,0,0.3)" }}>
          <WifiOff size={16} />
          <span>No internet connection detected. Please check your network to avoid order or upload interruptions.</span>
        </aside>
      )}
      <Navbar />
      <main key={location.pathname} className="page-mount-transition">
        <Outlet />
      </main>
      <Footer />
      {!hideFloatingChatbot && <FloatingChatbot />}
    </>
  );
}
