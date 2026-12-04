import React, { createContext, useContext, useState, useCallback, useEffect } from "react";

const AuthContext = createContext(null);

const API = process.env.REACT_APP_API_URL || "/api";

export function AuthProvider({ children }) {
  const [user, setUser]                 = useState(null);
  const [token, setToken]               = useState(() => localStorage.getItem("pf_token") || null);
  const [loading, setLoading]           = useState(true);
  // Impersonation state
  const [impersonation, setImpersonation] = useState(() => {
    const s = sessionStorage.getItem("pf_impersonation");
    return s ? JSON.parse(s) : null;
  });

  // ── Fetch /me on mount if token present ──────────────────────────────────────
  const fetchMe = useCallback(async (jwt) => {
    if (!jwt) { setLoading(false); return; }
    try {
      const res = await fetch(`${API}/platform-auth/me`, {
        headers: { Authorization: `Bearer ${jwt}` },
      });
      if (!res.ok) throw new Error("Token invalid");
      const data = await res.json();
      setUser(data);
    } catch {
      localStorage.removeItem("pf_token");
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMe(token); }, [token, fetchMe]);

  // ── Login: store JWT + fetch user ─────────────────────────────────────────────
  const login = useCallback((jwt) => {
    localStorage.setItem("pf_token", jwt);
    setToken(jwt);
    fetchMe(jwt);
  }, [fetchMe]);

  // ── Logout ────────────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    // End impersonation first if active
    setImpersonation(null);
    sessionStorage.removeItem("pf_impersonation");

    if (token) {
      try {
        await fetch(`${API}/platform-auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch { /* ignore */ }
    }
    localStorage.removeItem("pf_token");
    setToken(null);
    setUser(null);
  }, [token]);

  // ── Impersonate: start ────────────────────────────────────────────────────────
  const startImpersonation = useCallback((data) => {
    // data = { token, adminEmail, companyName }
    const imp = {
      token:       data.token,
      adminEmail:  data.adminEmail,
      companyName: data.companyName,
    };
    sessionStorage.setItem("pf_impersonation", JSON.stringify(imp));
    setImpersonation(imp);
  }, []);

  // ── Impersonate: end ──────────────────────────────────────────────────────────
  const endImpersonation = useCallback(() => {
    sessionStorage.removeItem("pf_impersonation");
    setImpersonation(null);
  }, []);

  // ── authHeader: use impersonation token when active ───────────────────────────
  const authHeader = useCallback(() => {
    const activeToken = token;
    return activeToken ? { Authorization: `Bearer ${activeToken}` } : {};
  }, [token]);

  const isSuperAdmin = user?.role === "super_admin";
  const isAdmin      = user?.role === "admin" || isSuperAdmin;
  const isUser       = !!user;

  return (
    <AuthContext.Provider value={{
      user, token, loading, login, logout, authHeader,
      isSuperAdmin, isAdmin, isUser,
      impersonation, startImpersonation, endImpersonation,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
