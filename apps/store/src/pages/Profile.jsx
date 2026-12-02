import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  Bell,
  Camera,
  Copy,
  FileText,
  Heart,
  LayoutDashboard,
  Lock,
  LogOut,
  MailCheck,
  MapPin,
  MessageCircle,
  MessageSquare,
  PackagePlus,
  RefreshCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  KeyRound,
  User
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { api, uploadFile } from "../lib/api.js";
import { useToast } from "../context/ToastContext.jsx";
import { formatCurrency } from "../lib/formatters.js";

const profileTabs = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "saved", label: "Saved", icon: Heart },
  { key: "settings", label: "Settings", icon: Settings },
  { key: "support", label: "Support", icon: MessageCircle },
  { key: "privacy", label: "Privacy Center", icon: ShieldCheck }
];

function getBranchId(branch) {
  if (!branch) return "";
  return typeof branch === "string" ? branch : branch._id || branch.id || "";
}

export function Profile() {
  const { user, isAuthenticated, logout, loading, updateUser } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileBranch, setProfileBranch] = useState("");
  const [branches, setBranches] = useState([]);
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [healthProfile, setHealthProfile] = useState({ allergies: "", chronicConditions: "", notes: "" });
  const [loyaltyHistory, setLoyaltyHistory] = useState({ currentPoints: 0, entries: [] });
  const [referral, setReferral] = useState(null);
  const [twoFactorEnrollment, setTwoFactorEnrollment] = useState(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorDisable, setTwoFactorDisable] = useState({ password: "", code: "" });
  const [recoveryCodes, setRecoveryCodes] = useState([]);

  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const isPushSupported = "serviceWorker" in navigator && "PushManager" in window;

  const [privacyExportLoading, setPrivacyExportLoading] = useState(false);
  const [privacyDeletionReason, setPrivacyDeletionReason] = useState("");
  const [privacyDeletionLoading, setPrivacyDeletionLoading] = useState(false);

  const handleDataExport = async () => {
    setPrivacyExportLoading(true);
    try {
      const data = await api("/customer/data-export");
      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(data, null, 2))}`;
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", jsonString);
      downloadAnchor.setAttribute("download", `DD_Pharmacy_Data_Export.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast("Data export generated and downloaded successfully.", "success");
    } catch (err) {
      showToast(err.message || "Failed to export data.", "error");
    } finally {
      setPrivacyExportLoading(false);
    }
  };

  const handleAccountDeletionSubmit = async (e) => {
    e.preventDefault();
    if (!window.confirm("Are you absolutely sure you want to request account deletion? This action requires administrator review and cannot be undone.")) {
      return;
    }
    setPrivacyDeletionLoading(true);
    try {
      await api("/customer/delete-request", {
        method: "POST",
        body: JSON.stringify({ reason: privacyDeletionReason })
      });
      showToast("Account deletion request submitted successfully for administrator review.", "success");
      setPrivacyDeletionReason("");
    } catch (err) {
      showToast(err.message || "Failed to submit deletion request.", "error");
    } finally {
      setPrivacyDeletionLoading(false);
    }
  };

  const [consultationDate, setConsultationDate] = useState("");
  const [consultationPreference, setConsultationPreference] = useState("Call");
  const [consultationMsg, setConsultationMsg] = useState("");
  const [consultationStatus, setConsultationStatus] = useState("");
  const [consultations, setConsultations] = useState([]);

  const [selectedOrder, setSelectedOrder] = useState("");
  const [complaintMsg, setComplaintMsg] = useState("");
  const [complaintStatus, setComplaintStatus] = useState("");

  useEffect(() => {
    setProfileName(user?.name || "");
    setProfilePhone(user?.phone || "");
    setProfileBranch(getBranchId(user?.selectedBranch));
    setHealthProfile({
      allergies: (user?.healthProfile?.allergies || []).join(", "),
      chronicConditions: (user?.healthProfile?.chronicConditions || []).join(", "),
      notes: user?.healthProfile?.notes || ""
    });
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated || !isPushSupported) return;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setIsSubscribed(!!sub))
      .catch(() => {});
  }, [isAuthenticated, isPushSupported]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const userBranchId = getBranchId(user?.selectedBranch);
    api("/branches")
      .then((data) => {
        const activeBranches = Array.isArray(data) ? data : [];
        setBranches(activeBranches);
        if (userBranchId) {
          setProfileBranch(userBranchId);
        } else {
          const preferred = activeBranches.find((branch) => branch.isDefault) || activeBranches[0];
          if (preferred?._id) setProfileBranch(preferred._id);
        }
      })
      .catch(() => setBranches([]));
  }, [isAuthenticated, user?.selectedBranch]);

  useEffect(() => {
    if (!isAuthenticated) return;
    Promise.all([
      api("/orders?limit=20"),
      api("/customer/loyalty-history").catch(() => ({ currentPoints: user?.loyaltyPoints || 0, entries: [] })),
      api("/customer/referral").catch(() => null),
      api("/customer/consultations").catch(() => ({ docs: [] }))
    ])
      .then(([data, loyaltyData, referralData, consultationData]) => {
        const docs = data?.docs || [];
        setOrders(docs);
        if (docs.length > 0) setSelectedOrder(docs[0]._id);
        setLoyaltyHistory(loyaltyData || { currentPoints: user?.loyaltyPoints || 0, entries: [] });
        setReferral(referralData);
        setConsultations(Array.isArray(consultationData) ? consultationData : (consultationData?.docs || []));
      })
      .catch(() => setOrders([]))
      .finally(() => setLoadingOrders(false));
  }, [isAuthenticated]);

  const orderStats = useMemo(() => ({
    total: orders.length,
    active: orders.filter((order) => !["Completed", "Cancelled"].includes(order.status)).length,
    completed: orders.filter((order) => order.status === "Completed").length
  }), [orders]);

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i += 1) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  async function togglePushSubscription() {
    if (!isPushSupported) return;
    setSubscribing(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (isSubscribed) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await sub.unsubscribe();
          await api("/customer/push/unsubscribe", {
            method: "POST",
            body: JSON.stringify({ endpoint: sub.endpoint })
          });
        }
        setIsSubscribed(false);
        showToast("Push notifications disabled", "success");
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error("Notification permission denied");
        const { publicKey } = await api("/customer/push/vapid-key");
        if (!publicKey) throw new Error("VAPID key not returned from server");

        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });

        await api("/customer/push/subscribe", {
          method: "POST",
          body: JSON.stringify({ subscription: sub.toJSON ? sub.toJSON() : sub })
        });
        setIsSubscribed(true);
        showToast("Push notifications enabled", "success");
      }
    } catch (err) {
      showToast(err.message || "Failed to update push subscription", "error");
    } finally {
      setSubscribing(false);
    }
  }

  async function handleProfileSubmit(e) {
    e.preventDefault();
    const name = profileName.trim();
    const phone = profilePhone.trim();
    if (name.length < 2) {
      showToast("Please enter your full name", "warning");
      return;
    }
    setProfileSaving(true);
    try {
      const updatedUser = await api("/customer/profile", {
        method: "PATCH",
        body: JSON.stringify({ name, phone, selectedBranch: profileBranch || "" })
      });
      updateUser({ ...user, ...updatedUser });
      showToast("Profile details updated", "success");
    } catch (err) {
      showToast(err.message || "Failed to update profile", "error");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showToast("Use JPG, PNG, or WebP for profile photo", "error");
      return;
    }
    setAvatarUploading(true);
    try {
      const uploaded = await uploadFile(file, "profile_image", "public");
      const updatedUser = await api("/customer/profile/avatar", {
        method: "PATCH",
        body: JSON.stringify({ publicId: uploaded.publicId })
      });
      updateUser({ ...user, ...updatedUser });
      showToast("Profile photo updated", "success");
    } catch (err) {
      showToast(err.message || "Failed to upload profile photo", "error");
    } finally {
      setAvatarUploading(false);
      event.target.value = "";
    }
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showToast("New passwords do not match", "error");
      return;
    }
    try {
      await api("/customer/password", {
        method: "PATCH",
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword
        })
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      showToast("Password changed successfully", "success");
    } catch (err) {
      showToast(err.message || "Failed to change password", "error");
    }
  }

  async function resendVerification() {
    try {
      await api("/auth/resend-verification", { method: "POST", body: "{}" });
      showToast("Verification email sent. Check your inbox.", "success");
    } catch (err) {
      showToast(err.message || "Unable to resend verification email", "error");
    }
  }

  async function beginTwoFactor() {
    try {
      setTwoFactorEnrollment(await api("/auth/2fa/enroll", { method: "POST", body: "{}" }));
      setTwoFactorCode("");
    } catch (err) {
      showToast(err.message || "Unable to start two-factor setup", "error");
    }
  }

  async function confirmTwoFactor(event) {
    event.preventDefault();
    try {
      const data = await api("/auth/2fa/confirm", { method: "POST", body: JSON.stringify({ code: twoFactorCode }) });
      updateUser({ ...user, ...data.user });
      setRecoveryCodes(data.recoveryCodes || []);
      setTwoFactorEnrollment(null);
      setTwoFactorCode("");
      showToast("Two-factor authentication enabled", "success");
    } catch (err) {
      showToast(err.message || "Unable to confirm authenticator code", "error");
    }
  }

  async function disableTwoFactor(event) {
    event.preventDefault();
    try {
      const data = await api("/auth/2fa/disable", { method: "POST", body: JSON.stringify(twoFactorDisable) });
      updateUser({ ...user, ...data.user });
      setTwoFactorDisable({ password: "", code: "" });
      setRecoveryCodes([]);
      showToast("Two-factor authentication disabled", "success");
    } catch (err) {
      showToast(err.message || "Unable to disable two-factor authentication", "error");
    }
  }

  async function handleHealthProfileSubmit(event) {
    event.preventDefault();
    const splitValues = (value) => value.split(",").map((item) => item.trim()).filter(Boolean);
    try {
      const saved = await api("/customer/health-profile", {
        method: "PATCH",
        body: JSON.stringify({
          allergies: splitValues(healthProfile.allergies),
          chronicConditions: splitValues(healthProfile.chronicConditions),
          notes: healthProfile.notes.trim()
        })
      });
      updateUser({ ...user, healthProfile: saved });
      showToast("Health profile saved for pharmacist review context", "success");
    } catch (err) {
      showToast(err.message || "Failed to save health profile", "error");
    }
  }

  async function handleConsultationSubmit(e) {
    e.preventDefault();
    setConsultationStatus("");
    if (!consultationDate || !consultationMsg.trim()) {
      setConsultationStatus("Please fill in all fields.");
      return;
    }
    try {
      const created = await api("/customer/consultations", {
        method: "POST",
        body: JSON.stringify({
          name: user?.name || "Customer",
          phone: user?.phone || "0000000000",
          preferredAt: consultationDate,
          message: consultationMsg,
          preference: consultationPreference
        })
      });
      if (created?._id) setConsultations((prev) => [created, ...prev]);
      setConsultationStatus("Consultation requested successfully.");
      setConsultationDate("");
      setConsultationMsg("");
    } catch (err) {
      setConsultationStatus(err.message || "Failed to request consultation.");
    }
  }

  async function handleComplaintSubmit(e) {
    e.preventDefault();
    setComplaintStatus("");
    if (!selectedOrder) {
      setComplaintStatus("Please select an order.");
      return;
    }
    if (!complaintMsg.trim()) {
      setComplaintStatus("Please write a reason/message.");
      return;
    }
    try {
      await api("/customer/complaints", {
        method: "POST",
        body: JSON.stringify({
          type: "Order Issue",
          order: selectedOrder,
          reason: complaintMsg.substring(0, 100) || "Order Issue",
          message: complaintMsg
        })
      });
      setComplaintStatus("Report submitted successfully.");
      setComplaintMsg("");
    } catch (err) {
      setComplaintStatus(err.message || "Failed to submit report.");
    }
  }

  if (loading) return <div className="page section-shell"><div className="skeleton-line" style={{ height: 200 }} /></div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return (
    <section className="page section-shell">
      <div className="profile-hero-panel">
        <div className="profile-user">
          <label className="profile-avatar-upload">
            {user?.avatar?.url ? <img src={user.avatar.url} alt={user.name || "Customer"} /> : <User size={32} />}
            <span><Camera size={15} /></span>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarChange} disabled={avatarUploading} />
          </label>
          <div>
            <span className="eyebrow">Premium Member</span>
            <h1>{user?.name || "Customer"}</h1>
            <p>{user?.email}</p>
          </div>
        </div>
        <div className="profile-stats">
          <div className="points-card">
            <Star size={20} className="gold-icon" />
            <div className="points-info">
              <strong>{user?.loyaltyPoints || 0}</strong>
              <span>Loyalty Points</span>
            </div>
          </div>
          <button className="button ghost" onClick={logout}>
            <LogOut size={18} /> Logout
          </button>
        </div>
      </div>

      <div className="profile-dashboard-layout">
        <aside className="profile-sidebar">
          {profileTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                type="button"
                key={tab.key}
                className={activeTab === tab.key ? "active" : ""}
                onClick={() => setActiveTab(tab.key)}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </aside>

        <div className="profile-panel-stack">
          {activeTab === "overview" && (
            <>
              <div className="profile-metric-grid">
                <Metric label="Total Orders" value={orderStats.total} />
                <Metric label="Active Orders" value={orderStats.active} />
                <Metric label="Completed" value={orderStats.completed} />
              </div>
              <PanelTitle eyebrow="Overview" title="Your pharmacy account" />
              <div className="profile-action-grid">
                <QuickLink icon={ShoppingBag} title="Orders" text="Track, reorder, cancel eligible orders." to={null} onClick={() => setActiveTab("orders")} />
                <QuickLink icon={Heart} title="Saved Items" text="Wishlist, saved products, and addresses." to={null} onClick={() => setActiveTab("saved")} />
                <QuickLink icon={Settings} title="Profile Settings" text="Photo, phone, password, push settings." to={null} onClick={() => setActiveTab("settings")} />
                <QuickLink icon={MessageCircle} title="Support" text="Consultations, complaints, and chat history." to={null} onClick={() => setActiveTab("support")} />
              </div>
            </>
          )}

          {activeTab === "orders" && (
            <>
              <PanelTitle eyebrow="Orders" title="Order overview" />
              <OrdersList orders={orders} loading={loadingOrders} />
            </>
          )}

          {activeTab === "saved" && (
            <>
              <PanelTitle eyebrow="Saved" title="Saved items and shortcuts" />
              <div className="profile-action-grid">
                <QuickLink icon={MapPin} title="Address Book" text="Manage saved delivery addresses." to="/profile/addresses" />
                <QuickLink icon={Heart} title="Wishlist" text="Open saved products and move items to cart." to="/wishlist" />
                <QuickLink icon={Bell} title="Notifications" text="Order, payment, prescription, and promotion updates." to="/notifications" />
                <QuickLink icon={FileText} title="Prescriptions" text="Track prescription review history." to="/prescription/history" />
                <QuickLink icon={MessageSquare} title="Product Questions" text="View answers from the pharmacy team." to="/product-questions" />
                <QuickLink icon={PackagePlus} title="Returns" text="Open complaints and return requests." to="/complaints" />
                <QuickLink icon={RefreshCcw} title="Recurring Requests" text="Ask pharmacists to review repeat medicine plans." to="/medicine-subscriptions" />
              </div>
              <section className="form-card">
                <div className="panel-heading-inline">
                  <Star size={18} />
                  <h3>Loyalty history</h3>
                </div>
                <p className="muted-text">Current balance: {loyaltyHistory.currentPoints ?? user?.loyaltyPoints ?? 0} points</p>
                <div className="compact-history-list">
                  {(loyaltyHistory.entries || []).slice(0, 6).map((entry, index) => (
                    <div key={`${entry.orderNumber}-${index}`}>
                      <span>{entry.description}</span>
                      <strong>{entry.points > 0 ? "+" : ""}{entry.points} pts</strong>
                    </div>
                  ))}
                  {(loyaltyHistory.entries || []).length === 0 && <span className="muted-text">No loyalty point movement yet.</span>}
                </div>
              </section>
              <section className="form-card">
                <div className="panel-heading-inline">
                  <PackagePlus size={18} />
                  <h3>Referral code</h3>
                </div>
                <p className="muted-text">Share this code with new customers. Referral rewards are applied after their first completed order.</p>
                <div className="referral-code-row">
                  <strong>{referral?.referralCode || user?.referralCode || "Generating..."}</strong>
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={async () => {
                      const code = referral?.referralCode || user?.referralCode || "";
                      if (!code) return;
                      await navigator.clipboard?.writeText(code);
                      showToast("Referral code copied", "success");
                    }}
                  >
                    <Copy size={14} /> Copy
                  </button>
                </div>
              </section>
            </>
          )}

          {activeTab === "settings" && (
            <>
              <PanelTitle eyebrow="Settings" title="Profile and security" />
              <article className="form-card profile-card">
                <MailCheck size={22} />
                <h3>Email verification</h3>
                <p>{user?.emailVerified ? "Your email is verified for account checkout." : "Verify your email before placing an account checkout order."}</p>
                {!user?.emailVerified && <button className="button ghost" type="button" onClick={resendVerification}>Resend verification email</button>}
              </article>

              <article className="form-card profile-card">
                <KeyRound size={22} />
                <h3>Two-factor authentication</h3>
                <p>{user?.twoFactorEnabled ? "Authenticator protection is active on password sign-in." : "Add an authenticator app code to protect your account."}</p>
                {!user?.twoFactorEnabled && !twoFactorEnrollment && <button className="button ghost" type="button" onClick={beginTwoFactor}>Set up authenticator</button>}
                {twoFactorEnrollment && (
                  <form className="security-setup-grid" onSubmit={confirmTwoFactor}>
                    <img src={twoFactorEnrollment.qrDataUrl} alt="Authenticator QR code" />
                    <p>Scan the QR code in your authenticator app, then enter the current 6-digit code.</p>
                    <input value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" required />
                    <button className="button primary" type="submit">Confirm authenticator</button>
                  </form>
                )}
                {user?.twoFactorEnabled && (
                  <form className="form-grid" onSubmit={disableTwoFactor}>
                    <label>Current password<input type="password" value={twoFactorDisable.password} onChange={(event) => setTwoFactorDisable({ ...twoFactorDisable, password: event.target.value })} required /></label>
                    <label>Authenticator or recovery code<input value={twoFactorDisable.code} onChange={(event) => setTwoFactorDisable({ ...twoFactorDisable, code: event.target.value })} required /></label>
                    <button className="button ghost" type="submit">Disable authenticator</button>
                  </form>
                )}
                {!!recoveryCodes.length && (
                  <div className="recovery-code-panel">
                    <strong>Store these one-time recovery codes securely</strong>
                    {recoveryCodes.map((code) => <code key={code}>{code}</code>)}
                  </div>
                )}
              </article>

              <form className="form-card" onSubmit={handleProfileSubmit}>
                <div className="form-grid">
                  <label>
                    Full name
                    <input value={profileName} onChange={(e) => setProfileName(e.target.value)} autoComplete="name" required />
                  </label>
                  <label>
                    Phone number
                    <input value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} autoComplete="tel" />
                  </label>
                  {branches.length > 0 && (
                    <label className="wide">
                      Preferred branch
                      <select value={profileBranch} onChange={(event) => setProfileBranch(event.target.value)}>
                        <option value="">Let the pharmacy team assign</option>
                        {branches.map((branch) => (
                          <option key={branch._id} value={branch._id}>
                            {branch.name}{branch.address ? ` - ${branch.address}` : ""}{branch.isDefault ? " (Default)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="form-actions" style={{ marginTop: 16 }}>
                  <button className="button primary" type="submit" disabled={profileSaving}>
                    {profileSaving ? "Saving..." : "Save Profile"}
                  </button>
                  <span>Email changes require staff support for account safety.</span>
                </div>
              </form>

              <form className="form-card" onSubmit={handlePasswordSubmit}>
                <div className="panel-heading-inline">
                  <Lock size={18} />
                  <h3>Change password</h3>
                </div>
                <div className="form-grid">
                  <label>
                    Current password
                    <input type="password" value={passwordForm.currentPassword} onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} required />
                  </label>
                  <label>
                    New password
                    <input type="password" minLength={8} value={passwordForm.newPassword} onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} required />
                  </label>
                  <label>
                    Confirm new password
                    <input type="password" minLength={8} value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} required />
                  </label>
                </div>
                <button className="button ghost" type="submit">Update Password</button>
              </form>

              <article className="form-card profile-card">
                <Bell size={22} />
                <h3>Push Notifications</h3>
                <p>{isSubscribed ? "Notifications are active on this browser." : "Receive instant updates on prescription, payment, and order events."}</p>
                <button
                  className={`button ${isSubscribed ? "ghost" : "primary"}`}
                  onClick={togglePushSubscription}
                  disabled={subscribing || !isPushSupported}
                >
                  {!isPushSupported ? "Not Supported" : subscribing ? "Processing..." : isSubscribed ? "Disable Push" : "Enable Push"}
                </button>
              </article>

              <form className="form-card" onSubmit={handleHealthProfileSubmit}>
                <div className="panel-heading-inline">
                  <ShieldCheck size={18} />
                  <h3>Health profile</h3>
                </div>
                <p className="muted-text">Optional pharmacist review context only. This does not trigger automatic diagnosis, dosage advice, or medicine recommendations.</p>
                <div className="form-grid">
                  <label>
                    Allergies
                    <input value={healthProfile.allergies} onChange={(e) => setHealthProfile({ ...healthProfile, allergies: e.target.value })} placeholder="Comma separated" />
                  </label>
                  <label>
                    Chronic conditions
                    <input value={healthProfile.chronicConditions} onChange={(e) => setHealthProfile({ ...healthProfile, chronicConditions: e.target.value })} placeholder="Comma separated" />
                  </label>
                  <label className="wide">
                    Notes for pharmacist
                    <textarea value={healthProfile.notes} onChange={(e) => setHealthProfile({ ...healthProfile, notes: e.target.value })} placeholder="Anything pharmacists should know before reviewing prescriptions." />
                  </label>
                </div>
                <button className="button ghost" type="submit">Save Health Profile</button>
              </form>
            </>
          )}

          {activeTab === "support" && (
            <>
              <PanelTitle eyebrow="Support" title="Consultation and order help" />
              <section className="cta-split">
                <form className="form-card" onSubmit={handleConsultationSubmit}>
                  <span className="eyebrow">Consultation</span>
                  <h3>Request pharmacist consultation</h3>
                  <label>
                    Preferred date/time
                    <input type="datetime-local" value={consultationDate} onChange={(e) => setConsultationDate(e.target.value)} required />
                  </label>
                  <label>
                    Preferred contact method
                    <select value={consultationPreference} onChange={(e) => setConsultationPreference(e.target.value)}>
                      <option>Call</option>
                      <option>Video</option>
                      <option>Chat</option>
                      <option>In-Person</option>
                    </select>
                  </label>
                  <label>
                    Message
                    <textarea placeholder="A human will review. No automatic medical advice." value={consultationMsg} onChange={(e) => setConsultationMsg(e.target.value)} required />
                  </label>
                  {consultationStatus && <div className="form-info">{consultationStatus}</div>}
                  <button className="button primary full" type="submit">Request Consultation</button>
                </form>

                <form className="form-card" onSubmit={handleComplaintSubmit}>
                  <span className="eyebrow">Complaint / Return</span>
                  <h3>Report an order issue</h3>
                  <label>
                    Order
                    <select value={selectedOrder} onChange={(e) => setSelectedOrder(e.target.value)} required>
                      {orders.length === 0 ? <option value="">No recent orders</option> : orders.map((o) => <option key={o._id} value={o._id}>{o.orderNumber} ({o.status})</option>)}
                    </select>
                  </label>
                  <label>
                    Reason
                    <textarea placeholder="Wrong item, damaged item, complaint, or return request." value={complaintMsg} onChange={(e) => setComplaintMsg(e.target.value)} required />
                  </label>
                  {complaintStatus && <div className="form-info">{complaintStatus}</div>}
                  <button className="button ghost full" type="submit">Submit Request</button>
                </form>
              </section>
              {consultations.length > 0 && (
                <section className="form-card" style={{ marginTop: "20px" }}>
                  <div className="panel-heading-inline">
                    <MessageCircle size={18} />
                    <h3>Recent Consultation Requests</h3>
                  </div>
                  <div className="ledger-list">
                    {consultations.slice(0, 8).map((c) => (
                      <div className="ledger-row" key={c._id}>
                        <div>
                          <strong>{c.preference || "Call"} — {c.preferredAt ? new Date(c.preferredAt).toLocaleString() : "Scheduled"}</strong>
                          <small className="muted-text" style={{ display: "block" }}>{c.message}</small>
                        </div>
                        <span className="status-chip">{c.status || "Pending"}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {activeTab === "privacy" && (
            <>
              <PanelTitle eyebrow="GDPR Privacy Center" title="Manage your personal data" />
              <section className="cta-split">
                <div className="form-card">
                  <span className="eyebrow">Data Portability</span>
                  <h3>Export Personal Data</h3>
                  <p className="text-muted" style={{ marginBottom: "1rem" }}>
                    Download a complete copy of your registered personal information (profile, orders, and consultations) in standard JSON format.
                  </p>
                  <button
                    className="button primary full"
                    onClick={handleDataExport}
                    disabled={privacyExportLoading}
                  >
                    {privacyExportLoading ? "Generating Export..." : "Download Data Export"}
                  </button>
                </div>

                <form className="form-card" onSubmit={handleAccountDeletionSubmit}>
                  <span className="eyebrow">Danger Zone</span>
                  <h3>Request Account Deletion</h3>
                  <p className="text-muted" style={{ marginBottom: "1rem" }}>
                    Request permanent erasure of your account details. This request is queued for administrator verification and compliance review.
                  </p>
                  <label>
                    Reason for deletion
                    <textarea
                      placeholder="Please let us know why you are leaving (optional)..."
                      value={privacyDeletionReason}
                      onChange={(e) => setPrivacyDeletionReason(e.target.value)}
                    />
                  </label>
                  <button
                    className="button danger full"
                    type="submit"
                    disabled={privacyDeletionLoading}
                  >
                    {privacyDeletionLoading ? "Submitting Request..." : "Request Permanent Deletion"}
                  </button>
                </form>
              </section>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function PanelTitle({ eyebrow, title }) {
  return (
    <div className="page-header compact">
      <span className="eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <article className="profile-metric">
      <strong>{value}</strong>
      <span>{label}</span>
    </article>
  );
}

function QuickLink({ icon: Icon, title, text, to, onClick }) {
  const content = (
    <>
      <Icon size={22} />
      <h3>{title}</h3>
      <p>{text}</p>
      <span className="button ghost small">{to ? "Open" : "Switch"}</span>
    </>
  );
  if (to) return <Link className="form-card profile-card" to={to}>{content}</Link>;
  return <button type="button" className="form-card profile-card profile-card-button" onClick={onClick}>{content}</button>;
}

function OrdersList({ orders, loading }) {
  if (loading) return <div className="skeleton-line" style={{ height: 120 }} />;
  if (orders.length === 0) return <div className="empty-state">No orders yet.</div>;

  return (
    <div className="cart-items">
      {orders.map((order) => (
        <Link className="cart-item" key={order._id} to={`/orders/${order._id}`}>
          <img src={order.items?.[0]?.image || "/placeholder.jpg"} alt="" className="cart-image" />
          <div className="cart-details">
            <strong>{order.orderNumber}</strong>
            <p>{order.status} - {order.fulfillmentMethod}</p>
            <div className="status-chip">{order.payment?.status || "Pending"}</div>
          </div>
          <div className="cart-price">
            <strong>{formatCurrency(order.total)}</strong>
          </div>
        </Link>
      ))}
    </div>
  );
}
