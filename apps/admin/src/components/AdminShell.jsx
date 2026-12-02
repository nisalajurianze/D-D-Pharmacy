import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, LogOut, Menu, Moon, Search, Sun, X } from "lucide-react";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { adminNavGroups, adminSections } from "../data/adminSections.js";
import { useTheme } from "../context/ThemeContext.jsx";
import { useToast } from "./ToastProvider.jsx";
import { api, API_BASE_URL } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";

export function AdminShell() {
  const [open, setOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast() || {};
  const { user, logout } = useAuth();
  const [unread, setUnread] = useState(0);
  const [commandQuery, setCommandQuery] = useState("");
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const addToastRef = useRef(addToast);
  const audioCtxRef = useRef(null);

  useEffect(() => {
    addToastRef.current = addToast;
  }, [addToast]);

  const commandResults = useMemo(() => {
    const query = commandQuery.trim().toLowerCase();
    if (!query) return [];
    return adminSections
      .map((section) => ({
        ...section,
        group: adminNavGroups.find((group) => group.keys.includes(section.key))?.label || "Overview"
      }))
      .filter((section) => {
        const haystack = `${section.label} ${section.description} ${section.group}`.toLowerCase();
        return haystack.includes(query);
      })
      .slice(0, 7);
  }, [commandQuery]);

  const dashboardSection = adminSections.find((section) => section.key === "dashboard");
  const activeWorkspace = useMemo(() => {
    return adminNavGroups.find((group) => group.sections.some((section) => location.pathname.startsWith(section.path)));
  }, [location.pathname]);

  const openCommandResult = useCallback((section) => {
    navigate(section.path);
    setCommandQuery("");
    setCommandOpen(false);
    setOpen(false);
  }, [navigate]);

  const handleCommandSubmit = useCallback((event) => {
    event.preventDefault();
    if (commandResults[0]) openCommandResult(commandResults[0]);
  }, [commandResults, openCommandResult]);

  const openWorkspace = useCallback((group) => {
    const firstPage = group.sections[0];
    if (!firstPage) return;
    navigate(firstPage.path);
    setOpen(false);
  }, [navigate]);

  // Update dynamic page titles
  useEffect(() => {
    const path = location.pathname;
    let title = "Admin Dashboard | Premium Pharmacy";
    if (path === "/admin" || path === "/admin/dashboard" || path === "/admin/") {
      title = "Dashboard | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/products")) {
      title = "Products Management | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/orders")) {
      title = "Orders Management | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/prescriptions")) {
      title = "Prescriptions Review | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/inventory")) {
      title = "Inventory & Stock | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/users")) {
      title = "Users & Roles | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/suppliers")) {
      title = "Suppliers Management | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/resources")) {
      title = "Manual Orders & Resources | Premium Pharmacy Admin";
    } else if (path.startsWith("/admin/audit-logs")) {
      title = "Security Audit Logs | Premium Pharmacy Admin";
    } else {
      const parts = path.replace(/^\/admin\/?/, "").split("/").filter(Boolean);
      if (parts.length > 0) {
        const formatted = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).replace(/-/g, " ")).join(" - ");
        title = `${formatted} | Premium Pharmacy Admin`;
      }
    }
    document.title = title;
  }, [location.pathname]);

  // Fetch initial unread count on mount
  useEffect(() => {
    let cancelled = false;
    async function fetchUnread() {
      try {
        const res = await api("/admin/notifications/unread-count");
        if (!cancelled) setUnread(res?.unreadCount || 0);
      } catch {
        if (!cancelled) setUnread(0);
      }
    }
    fetchUnread();
    return () => {
      cancelled = true;
    };
  }, []);

  // Establish SSE connection for real-time notifications
  useEffect(() => {
    let eventSource;
    let retryTimeout;
    let closed = false;
    let retryAttempt = 0;

    function scheduleReconnect(err) {
      if (closed) return;
      console.warn("Admin SSE connection will retry:", err);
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
      eventSource = new EventSource(`${API_BASE_URL}/admin/notifications/stream`, { withCredentials: true });

      eventSource.onopen = () => {
        retryAttempt = 0;
      };

      eventSource.onmessage = (event) => {
        try {
          const notification = JSON.parse(event.data);
          if (notification.type === "ping") return;

          // Dispatch toast alert
          const message = notification.title 
            ? `${notification.title}: ${notification.message}` 
            : (notification.message || "New notification received");
          
          const isHighPriority = ["order_created", "guest_order_created", "prescription_review", "prescription_uploaded"].includes(notification.type);
          
          if (isHighPriority) {
            addToastRef.current?.(message, "error"); // Use 'error' or a distinct visual style for high priority
            // Play a synthetic beep sound reusing single AudioContext
            try {
              const Ctx = window.AudioContext || window.webkitAudioContext;
              if (Ctx) {
                if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
                const audioCtx = audioCtxRef.current;
                if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
                const oscillator = audioCtx.createOscillator();
                const gainNode = audioCtx.createGain();
                oscillator.connect(gainNode);
                gainNode.connect(audioCtx.destination);
                oscillator.type = "sine";
                oscillator.frequency.setValueAtTime(880, audioCtx.currentTime);
                gainNode.gain.setValueAtTime(0.35, audioCtx.currentTime);
                gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
                oscillator.start(audioCtx.currentTime);
                oscillator.stop(audioCtx.currentTime + 0.45);
              }
            } catch (err) {
              console.warn("Failed to play audio alert", err);
            }
          } else {
            addToastRef.current?.(message, "info");
          }

          // Increment unread count
          setUnread((prev) => prev + 1);
          window.dispatchEvent(new CustomEvent("pharmacy:admin-notification", { detail: notification }));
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
  }, []);

  useEffect(() => {
    const syncUnread = () => {
      api("/admin/notifications/unread-count")
        .then((res) => setUnread(res?.unreadCount || 0))
        .catch(() => {});
    };
    window.addEventListener("pharmacy:admin-unread-sync", syncUnread);
    return () => window.removeEventListener("pharmacy:admin-unread-sync", syncUnread);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    const handler = (e) => {
      addToast?.(e.detail.message, e.detail.type);
    };
    window.addEventListener("show-toast", handler);
    return () => window.removeEventListener("show-toast", handler);
  }, [addToast]);

  return (
    <div className="admin-shell">
      {open && <div className="sidebar-backdrop mobile-only" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside className={`sidebar ${open ? "is-open" : ""}`}>
        <div className="sidebar-head">
          <div className="brand"><span>+</span><strong>Pharmacy Admin</strong></div>
          <button className="icon-button mobile-only" type="button" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        {dashboardSection && (
          <NavLink className="sidebar-dashboard-link" to={dashboardSection.path} onClick={() => setOpen(false)}>
            <dashboardSection.Icon size={18} />
            <span>{dashboardSection.label}</span>
          </NavLink>
        )}
        <nav className="sidebar-groups" aria-label="Admin workspaces">
          {adminNavGroups.map((group) => {
            const isActiveGroup = group.sections.some((section) => location.pathname.startsWith(section.path));
            const LeadIcon = group.sections[0]?.Icon;
            return (
              <button
                className={`sidebar-workspace ${isActiveGroup ? "is-active" : ""}`}
                type="button"
                key={group.label}
                onClick={() => openWorkspace(group)}
              >
                {LeadIcon && <LeadIcon size={18} />}
                <span>
                  <strong>{group.label}</strong>
                  <small>{group.description}</small>
                </span>
                {group.sections.some((section) => section.label === "Notifications") && unread > 0 ? (
                  <span className="count-chip">{unread}</span>
                ) : (
                  <ChevronRight size={16} />
                )}
              </button>
            );
          })}
        </nav>
      </aside>
      <div className="admin-main">
        <header className="topbar">
          <button className="icon-button mobile-only" type="button" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <form className="top-search admin-command-search" onSubmit={handleCommandSubmit}>
            <Search size={17} />
            <input
              placeholder="Search admin pages..."
              aria-label="Search admin pages"
              value={commandQuery}
              onChange={(event) => {
                setCommandQuery(event.target.value);
                setCommandOpen(true);
              }}
              onFocus={() => setCommandOpen(true)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setCommandOpen(false);
                  setCommandQuery("");
                }
              }}
            />
            {commandOpen && commandQuery.trim() && (
              <div className="admin-command-menu">
                {commandResults.length > 0 ? (
                  commandResults.map((section) => {
                    const Icon = section.Icon;
                    return (
                      <button key={section.path} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => openCommandResult(section)}>
                        <Icon size={16} />
                        <span>
                          <strong>{section.label}</strong>
                          <small>{section.group}</small>
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="admin-command-empty">No matching admin page</div>
                )}
              </div>
            )}
          </form>
          <button className="icon-button" type="button" aria-label="Toggle theme" onClick={toggleTheme}>{theme === "light" ? <Moon size={19} /> : <Sun size={19} />}</button>
          <button className="icon-button" type="button" aria-label="Log out" onClick={logout}><LogOut size={18} /></button>
          <div className="user-pill">{user?.name || "Admin"}</div>
        </header>
        {activeWorkspace && (
          <div className="workspace-strip" aria-label={`${activeWorkspace.label} related pages`}>
            <div>
              <span>{activeWorkspace.label}</span>
              <small>{activeWorkspace.description}</small>
            </div>
            <nav>
              {activeWorkspace.sections.map(({ label, path, Icon }) => (
                <NavLink key={path} to={path}>
                  <Icon size={14} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        )}
        <Outlet />
      </div>
    </div>
  );
}
