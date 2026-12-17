import React, { useCallback, useEffect, useState } from "react";
import { Bell, Database, RefreshCw, ShieldCheck } from "lucide-react";
import { api, formatApiError } from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import {
  Card,
  EmptyState,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  StatusBadge,
  SuccessAlert,
  useToast,
} from "../components/ui/Primitives";

export const NotificationsPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/notifications");
      setItems(res.data.items || []);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    setError("");
    try {
      await api.post("/notifications/read");
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="13 / AUDIT & ALERT RECORDS"
        title="Notifications & System Alerts"
        subtitle="Test failures, approval gates, and deployment verification events"
        actions={
          <button
            type="button"
            onClick={markAllRead}
            className="border border-[#242724] bg-[#FAF8F4] px-3 py-1.5 font-mono text-xs uppercase text-[#242724] hover:bg-[#242724] hover:text-[#F1EEE7]"
          >
            Mark All Read
          </button>
        }
      />
      {error && <ErrorAlert message={error} />}
      {loading ? (
        <LoadingBlock label="LOADING ALERT FEED..." />
      ) : items.length === 0 ? (
        <EmptyState title="No Notifications Recorded" description="Alerts appear here when test failures or release events occur." />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card key={n.id} className={n.is_read ? "opacity-75" : "border-[#E66B36]"}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Bell className="mt-0.5 h-4 w-4 text-[#E66B36]" />
                  <div>
                    <div className="font-display text-sm font-bold text-[#242724]">{n.title}</div>
                    <p className="mt-0.5 text-xs text-[#454842]">{n.message}</p>
                    <div className="mt-1 font-mono text-[11px] text-[#5B5E58]">
                      category: {n.category} // email: {n.email_status}
                    </div>
                  </div>
                </div>
                <StatusBadge status={n.severity} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const UserManagementPage: React.FC = () => {
  const { notify } = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/users");
      setUsers(res.data.items || []);
      setRoles(res.data.roles || []);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changeRole = async (userId: string, primary_role: string) => {
    setError("");
    setMsg("");
    try {
      await api.patch(`/users/${userId}/role`, { primary_role });
      setMsg("User role updated.");
      notify(`Assigned role: ${primary_role}`, "success");
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="14 / ADMINISTRATION"
        title="User Management & RBAC"
        subtitle="Manage enterprise operator roles across Super Admin, Administrator, Project Manager, Developer, QA Engineer, and Release Manager"
      />
      {error && <ErrorAlert message={error} />}
      {msg && <SuccessAlert message={msg} />}
      {loading ? (
        <LoadingBlock label="LOADING OPERATOR DIRECTORY..." />
      ) : (
        <div className="overflow-x-auto border border-[#D3D0C7] bg-[#FAF8F4]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D3D0C7] bg-[#E7E5DD] font-mono text-[11px] uppercase text-[#5B5E58]">
              <tr>
                <th className="px-4 py-3">Operator</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D3D0C7]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-[#242724]">{u.full_name}</td>
                  <td className="px-4 py-3 font-mono text-[#5B5E58]">{u.email}</td>
                  <td className="px-4 py-3">
                    <select
                      value={u.primary_role}
                      onChange={(e) => changeRole(u.id, e.target.value)}
                      className="border border-[#D3D0C7] bg-[#F1EEE7] px-2 py-1 font-mono text-xs text-[#242724]"
                    >
                      {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={u.is_active ? "active" : "inactive"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      await api.patch("/auth/profile", { full_name: fullName });
      await refreshProfile();
      setMsg("Profile settings updated.");
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="14 / WORKSPACE SETTINGS"
        title="Operator Profile & Security Policy"
        subtitle="Manage your profile and review backend credential isolation rules"
      />
      {error && <ErrorAlert message={error} />}
      {msg && <SuccessAlert message={msg} />}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
            Operator Details
          </h3>
          <form onSubmit={save} className="space-y-4">
            <div>
              <label className="block font-mono text-[11px] uppercase text-[#5B5E58]">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase text-[#5B5E58]">Assigned Role</label>
              <input
                disabled
                value={user?.primary_role || ""}
                className="mt-1 w-full border border-[#D3D0C7] bg-[#E7E5DD] px-3 py-2 font-mono text-xs text-[#5B5E58]"
              />
            </div>
            <button className="border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs uppercase text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]">
              Save Changes
            </button>
          </form>
        </Card>
        <Card>
          <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
            Credential Isolation Policy
          </h3>
          <p className="text-xs leading-relaxed text-[#454842]">
            Database connection strings, JWT signing secrets, GitHub tokens, and SMTP passwords live exclusively in
            backend environment variables (<code className="font-mono text-[#E66B36]">.env</code>) and are never
            persisted or exposed in frontend bundles.
          </p>
        </Card>
      </div>
    </div>
  );
};

export const DatabaseConnectionsPage: React.FC = () => {
  const { dbStatus, refreshDbStatus } = useAuth();
  const [providers, setProviders] = useState<any[]>([]);
  const [testUrl, setTestUrl] = useState("");
  const [testResult, setTestResult] = useState<any>(null);
  const [migrating, setMigrating] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/database/providers").then((res) => setProviders(res.data.providers || [])).catch(() => {});
  }, []);

  const runTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setTestResult(null);
    try {
      const res = await api.post("/database/test-connection", { database_url: testUrl || undefined });
      setTestResult(res.data);
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  const runMigrations = async () => {
    setMigrating(true);
    setError("");
    setMsg("");
    try {
      const res = await api.post("/database/migrate");
      setMsg(`Migrations applied cleanly: ${res.data.status}`);
      await refreshDbStatus();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setMigrating(false);
    }
  };

  const primary = dbStatus?.primary;

  return (
    <div>
      <PageHeader
        section="12 / DATABASE INFRASTRUCTURE"
        title="Database Connections & Adapters"
        subtitle="Authoritative PostgreSQL (Neon / Railway / Supabase / Local) + optional secondary adapters"
        actions={
          <button
            type="button"
            onClick={() => refreshDbStatus()}
            className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#FAF8F4] px-3 py-2 font-mono text-xs uppercase text-[#242724] hover:bg-[#242724] hover:text-[#F1EEE7]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
          </button>
        }
      />

      {error && <ErrorAlert message={error} />}
      {msg && <SuccessAlert message={msg} />}

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        <Card>
          <div className="flex items-center justify-between mb-3 border-b border-[#D3D0C7] pb-2">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#E66B36]" />
              <h3 className="font-display text-base font-bold text-[#242724]">Primary Relational Database</h3>
            </div>
            <StatusBadge status={primary?.status || "unknown"} />
          </div>
          <dl className="divide-y divide-[#D3D0C7] text-xs">
            <div className="flex justify-between py-2">
              <dt className="font-mono uppercase text-[#5B5E58]">Detected Provider</dt>
              <dd className="font-mono font-semibold text-[#242724]">{primary?.provider || "unconfigured"}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="font-mono uppercase text-[#5B5E58]">SSL Mode</dt>
              <dd className="font-mono text-[#242724]">{primary?.ssl_enabled ? "Required / Enabled" : "Disabled / N/A"}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="font-mono uppercase text-[#5B5E58]">Latency</dt>
              <dd className="font-mono text-[#242724]">{primary?.latency_ms != null ? `${primary.latency_ms} ms` : "—"}</dd>
            </div>
            <div className="flex justify-between py-2 gap-4">
              <dt className="font-mono uppercase text-[#5B5E58]">Endpoint (Masked)</dt>
              <dd className="font-mono text-[#242724] truncate max-w-xs">{primary?.masked_url || "Not set"}</dd>
            </div>
          </dl>
          {primary?.error && <p className="mt-3 font-mono text-xs text-[#B84A3A]">{primary.error}</p>}
          <div className="mt-4">
            <button
              type="button"
              onClick={runMigrations}
              disabled={migrating || !primary?.connected}
              className="border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs font-semibold uppercase text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36] disabled:opacity-40"
            >
              {migrating ? "RUNNING ALEMBIC UPGRADE..." : "Run Safe Alembic Migrations"}
            </button>
          </div>
        </Card>

        <Card>
          <h3 className="font-display text-base font-bold text-[#242724] mb-1">Validate Connection String</h3>
          <p className="text-xs text-[#5B5E58] mb-3">
            Test a Neon, Railway, Supabase, or Local PostgreSQL URI in memory (never stored in browser).
          </p>
          <form onSubmit={runTest} className="space-y-3">
            <input
              type="password"
              value={testUrl}
              onChange={(e) => setTestUrl(e.target.value)}
              placeholder="postgresql://user:password@ep-xxxx.neon.tech/enviroforge?sslmode=require"
              className="w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
            />
            <button className="border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase text-white hover:bg-[#242724]">
              Test Connection
            </button>
          </form>
          {testResult && (
            <div className="mt-3 border border-[#D3D0C7] bg-[#F1EEE7] p-3 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span>PROVIDER: <strong>{testResult.provider}</strong></span>
                <StatusBadge status={testResult.status} />
              </div>
              {testResult.error && <div className="mt-1 text-[#B84A3A]">{testResult.error}</div>}
              {testResult.server_version && <div className="mt-1 text-[#617568]">{testResult.server_version}</div>}
            </div>
          )}
        </Card>
      </div>

      <Card className="mb-6">
        <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
          Secondary & Additional Database Adapters
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(dbStatus?.secondary_adapters || []).map((ad) => (
            <div key={ad.id} className="border border-[#D3D0C7] bg-[#F1EEE7] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#242724]">{ad.name}</span>
                <StatusBadge status={ad.status} />
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#5B5E58]">{ad.env_var}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
          Provider Configuration Guides
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {providers.map((p) => (
            <div key={p.id} className="border border-[#D3D0C7] bg-[#F1EEE7] p-3 text-xs">
              <div className="font-mono font-semibold text-[#E66B36]">{p.name}</div>
              <div className="mt-1 text-[#454842]">{p.notes}</div>
              <div className="mt-2 font-mono text-[11px] text-[#5B5E58] break-all">{p.example_url}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export const SystemHealthPage: React.FC = () => {
  const [health, setHealth] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [audits, setAudits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api.get("/monitoring/health"),
      api.get("/monitoring/metrics"),
      api.get("/audit-logs"),
    ])
      .then(([h, m, a]) => {
        setHealth(h.data);
        setMetrics(m.data);
        setAudits(a.data.items || []);
      })
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        section="12 / SYSTEM MONITORING"
        title="System Health & Security Audit Trail"
        subtitle="Live host telemetry, container daemon probe, microservice status, and audit records"
      />
      {error && <ErrorAlert message={error} />}
      {loading ? (
        <LoadingBlock label="PROBING SYSTEM TELEMETRY..." />
      ) : (
        <div className="space-y-6">
          <div className="grid border border-[#242724] bg-[#FAF8F4] sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#D3D0C7]">
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">CPU UTILIZATION</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#242724]">{metrics?.cpu_usage_percent ?? 0}%</div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">MEMORY UTILIZATION</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#E66B36]">{metrics?.memory_usage_percent ?? 0}%</div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">DOCKER DAEMON</div>
              <div className="mt-2">
                <StatusBadge status={health?.docker_daemon?.available ? "connected" : "unavailable"} />
              </div>
            </div>
            <div className="p-4">
              <div className="font-mono text-[10px] uppercase text-[#5B5E58]">JAVA SPRING BOOT</div>
              <div className="mt-2">
                <StatusBadge status={health?.java_core_service?.status || "unavailable"} />
              </div>
            </div>
          </div>

          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
              <ShieldCheck className="h-4 w-4 text-[#617568]" /> Security Audit Log
            </h3>
            {audits.length === 0 ? (
              <p className="font-mono text-xs text-[#5B5E58]">No audit entries logged yet.</p>
            ) : (
              <div className="max-h-80 overflow-y-auto border border-[#D3D0C7] bg-[#F1EEE7]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D3D0C7] bg-[#E7E5DD] font-mono text-[11px] uppercase text-[#5B5E58]">
                    <tr>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Resource</th>
                      <th className="px-3 py-2 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D3D0C7]">
                    {audits.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-[#242724]">{a.action}</td>
                        <td className="px-3 py-2 font-mono text-[#5B5E58]">{a.resource_type}</td>
                        <td className="px-3 py-2 text-right font-mono text-[#5B5E58]">
                          {new Date(a.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
