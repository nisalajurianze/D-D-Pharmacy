import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck, Loader2, Settings, Volume2, Vibrate } from "lucide-react";
import { api } from "../lib/api.js";
import { EmptyState } from "../components/EmptyState.jsx";

export function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");
  const [preferences, setPreferences] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      setError("");
      const params = new URLSearchParams();
      if (unreadOnly) params.set("unread", "true");
      if (typeFilter !== "all") params.set("type", typeFilter);
      const [list, count, nextPreferences] = await Promise.all([
        api(`/customer/notifications?${params.toString()}`),
        api("/customer/notifications/unread-count"),
        preferences ? Promise.resolve(preferences) : api("/customer/notification-preferences").catch(() => null)
      ]);
      setNotifications(list?.docs || []);
      setUnread(count?.unreadCount || 0);
      if (preferences === null) setPreferences(nextPreferences || {});
    } catch (err) {
      setNotifications([]);
      setUnread(0);
      setError(err.message || "Unable to load notifications.");
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [unreadOnly, typeFilter]);

  async function markRead(id) {
    try { await api(`/customer/notifications/${id}/read`, { method: "PATCH" }); load(); } catch (err) { setError(err.message || "Unable to mark notification as read."); }
  }
  async function markAllRead() {
    try { await api("/customer/notifications/read-all", { method: "PATCH" }); load(); } catch (err) { setError(err.message || "Unable to mark notifications as read."); }
  }
  async function updatePreference(key, value) {
    const next = { ...(preferences || {}), [key]: value };
    setPreferences(next);
    try {
      const saved = await api("/customer/notification-preferences", {
        method: "PATCH",
        body: JSON.stringify({ [key]: value })
      });
      setPreferences(saved || next);
    } catch (err) {
      setError(err.message || "Unable to update notification preference.");
    }
  }

  if (loading) return (
    <section className="page section-shell narrow">
      <div className="page-heading"><span className="eyebrow">Notifications</span><h1>Notification Center</h1></div>
      <div className="empty-state"><Loader2 className="spin" size={22} /> Loading…</div>
    </section>
  );

  return (
    <section className="page section-shell narrow">
      <div className="page-heading">
        <span className="eyebrow">Notifications</span>
        <h1>Notification Center</h1>
      </div>
      {error && <div className="safe-note" style={{ marginBottom: 16 }}>{error}</div>}
      <div className="list-toolbar">
        <button className={`chip ${unreadOnly ? "" : "outlined"}`} onClick={() => setUnreadOnly(!unreadOnly)}>
          <Bell size={14} /> {unreadOnly ? "All notifications" : `Unread (${unread})`}
        </button>
        {["all", "order", "prescription", "payment", "promotion", "support"].map((type) => (
          <button key={type} className={`chip ${typeFilter === type ? "" : "outlined"}`} type="button" onClick={() => setTypeFilter(type)}>
            {type.charAt(0).toUpperCase() + type.slice(1)}
          </button>
        ))}
        {unread > 0 && (
          <button className="button ghost small" onClick={markAllRead}>
            <CheckCheck size={14} /> Mark all read
          </button>
        )}
      </div>
      <div className="notification-preferences">
        <span><Settings size={15} /> Preferences</span>
        <label><input type="checkbox" checked={preferences?.promotions !== false} onChange={(e) => updatePreference("promotions", e.target.checked)} /> Promotions</label>
        <label><input type="checkbox" checked={preferences?.order !== false} onChange={(e) => updatePreference("order", e.target.checked)} /> Orders</label>
        <label><input type="checkbox" checked={preferences?.prescription !== false} onChange={(e) => updatePreference("prescription", e.target.checked)} /> Prescriptions</label>
        <label><input type="checkbox" checked={preferences?.sound === true} onChange={(e) => updatePreference("sound", e.target.checked)} /> <Volume2 size={14} /> Sound</label>
        <label><input type="checkbox" checked={preferences?.vibration !== false} onChange={(e) => updatePreference("vibration", e.target.checked)} /> <Vibrate size={14} /> Vibration</label>
      </div>
      {notifications.length === 0 ? (
        <EmptyState
          title="No Notifications Yet"
          description="We'll notify you here about your order status updates, prescriptions, and health queries."
          illustrationType="notifications"
        />
      ) : (
        <div className="notification-list">
          {notifications.map((n) => (
            <article
              key={n._id}
              className={`notification-item ${n.readAt ? "" : "unread"}`}
              onClick={() => !n.readAt && markRead(n._id)}
              role="button"
              tabIndex={0}
            >
              <div>
                <strong>{n.title}</strong>
                <p>{n.message}</p>
                <small>{new Date(n.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
              </div>
              {n.link && <Link className="button ghost small" to={n.link}>View</Link>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
