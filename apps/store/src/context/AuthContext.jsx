import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api.js";

const AuthContext = createContext(null);
const USER_CACHE_KEY = "pharmacy-user";

function persistUserHint(user) {
  if (!user) {
    localStorage.removeItem(USER_CACHE_KEY);
    return;
  }
  const { _id, id, name, email, phone, role, avatar, loyaltyPoints, emailVerifiedAt, selectedBranch } = user;
  const resolvedId = _id || id;
  localStorage.setItem(
    USER_CACHE_KEY,
    JSON.stringify({ _id: resolvedId, id: resolvedId, name, email, phone, role, avatar, loyaltyPoints, emailVerifiedAt, selectedBranch })
  );
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem(USER_CACHE_KEY);
      return stored && stored !== "undefined" ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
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
      .catch((err) => {
        if (!active) return;
        if (err?.status === 401 || err?.status === 403) {
          setUser(null);
          persistUserHint(null);
        }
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
      isAuthenticated: !!user,
      login(userData) {
        setUser(userData);
        persistUserHint(userData);
      },
      async logout() {
        try {
          await api("/auth/logout", { method: "POST" });
        } catch {
          // Ignore failures to allow client-side logout to proceed
        }
        setUser(null);
        persistUserHint(null);
      },
      updateUser(nextUser) {
        setUser(nextUser);
        persistUserHint(nextUser);
      }
    }),
    [user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
