import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../api/client";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  full_name: string;
  primary_role: string;
  is_active: boolean;
  avatar_url?: string | null;
}

export interface DatabaseStatus {
  primary: {
    provider: string;
    status: string;
    configured: boolean;
    connected: boolean;
    ssl_enabled: boolean;
    latency_ms?: number | null;
    database_name?: string | null;
    server_version?: string | null;
    masked_url?: string | null;
    missing_config?: string[];
    error?: string | null;
  };
  secondary_adapters: any[];
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  dbStatus: DatabaseStatus | null;
  refreshDbStatus: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    username: string;
    full_name: string;
    password: string;
    role: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [dbStatus, setDbStatus] = useState<DatabaseStatus | null>(null);

  const refreshDbStatus = useCallback(async () => {
    try {
      const res = await api.get("/database/status");
      setDbStatus(res.data);
    } catch {
      setDbStatus(null);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem("ef_access_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get("/auth/profile");
      setUser(res.data.user);
    } catch {
      setUser(null);
      localStorage.removeItem("ef_access_token");
      localStorage.removeItem("ef_refresh_token");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshDbStatus();
    refreshProfile();
  }, [refreshDbStatus, refreshProfile]);

  const login = async (email: string, password: string) => {
    const res = await api.post("/auth/login", { email, password });
    localStorage.setItem("ef_access_token", res.data.access_token);
    localStorage.setItem("ef_refresh_token", res.data.refresh_token);
    setUser(res.data.user);
  };

  const register = async (payload: {
    email: string;
    username: string;
    full_name: string;
    password: string;
    role: string;
  }) => {
    const res = await api.post("/auth/register", payload);
    localStorage.setItem("ef_access_token", res.data.access_token);
    localStorage.setItem("ef_refresh_token", res.data.refresh_token);
    setUser(res.data.user);
  };

  const logout = async () => {
    const refresh = localStorage.getItem("ef_refresh_token");
    try {
      await api.post("/auth/logout", refresh ? { refresh_token: refresh } : {});
    } catch {
      // Ignore logout network error
    }
    localStorage.removeItem("ef_access_token");
    localStorage.removeItem("ef_refresh_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, dbStatus, refreshDbStatus, login, register, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
