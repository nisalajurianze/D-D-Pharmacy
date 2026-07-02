import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "../lib/api.js";

const AuthContext = createContext(null);
const USER_CACHE_KEY = "pharmacy-admin-user";

function persistUserHint(user) {
  if (!user) {
    localStorage.removeItem(USER_CACHE_KEY);
    return;
  }
  const { _id, name, email, role, permissions, permissionProfile, avatar } = user;
  localStorage.setItem(USER_CACHE_KEY, JSON.stringify({ _id, name, email, role, permissions, permissionProfile, avatar }));
}

function readUserHint() {
  try {
    return JSON.parse(localStorage.getItem(USER_CACHE_KEY) || "null");
  } catch {
    localStorage.removeItem(USER_CACHE_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUserHint);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api("/auth/session", { method: "POST" })
      .then((currentUser) => {
        if (!active) return;
        if (currentUser) {
          setUser(currentUser);
          persistUserHint(currentUser);
        } else {
          setUser(null);
          persistUserHint(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        persistUserHint(null);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      setUser(nextUser) {
        setUser(nextUser);
        persistUserHint(nextUser);
      },
      async logout() {
        try {
          await api("/auth/logout", { method: "POST" });
        } catch {
          // Local session cleanup still protects the admin UI if the network fails.
        } finally {
          setUser(null);
          persistUserHint(null);
        }
      }
    }),
    [user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function RequireAdmin({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  const allowedRoles = ["Super Admin", "Admin", "Pharmacist / Staff"];

  if (loading) return <div className="admin-page"><div className="skeleton-line" /></div>;
  if (!user || !allowedRoles.includes(user.role)) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
