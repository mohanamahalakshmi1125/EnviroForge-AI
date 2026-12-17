import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { ArrowUpRight, Play, Plus, RefreshCw } from "lucide-react";
import { api, formatApiError } from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import {
  Card,
  EmptyState,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  StatusBadge,
} from "../components/ui/Primitives";

export const DashboardPage: React.FC = () => {
  const { user, dbStatus } = useAuth();
  const [data, setData] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashRes, projRes] = await Promise.all([
        api.get("/analytics/dashboard", { params: selectedProject ? { project_id: selectedProject } : {} }),
        api.get("/projects"),
      ]);
      setData(dashRes.data);
      setProjects(projRes.data.items || []);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [selectedProject]);

  useEffect(() => {
    load();
  }, [load]);

  const kpis = data?.kpis || {};
  const activeProjObj = projects.find((p) => p.id === selectedProject) || projects[0] || null;

  return (
    <div>
      <PageHeader
        section="01 / ENGINEERING CONTROL ROOM"
        title="Operations Overview"
        subtitle="Live workspace telemetry aggregated directly from database records"
        actions={
          <>
            <select
              aria-label="Filter by workspace project"
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="border border-[#D3D0C7] bg-[#FAF8F4] px-3 py-2 font-mono text-xs text-[#242724]"
            >
              <option value="">WORKSPACE: ALL PROJECTS</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 border border-[#D3D0C7] bg-[#FAF8F4] px-3 py-2 font-mono text-xs text-[#242724] hover:border-[#242724]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <Link
              to="/projects"
              className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724]"
            >
              <Plus className="h-3.5 w-3.5" /> New Project
            </Link>
          </>
        }
      />

      {/* Top Engineering Telemetry Strip */}
      <div className="mb-6 grid border border-[#242724] bg-[#FAF8F4] sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#D3D0C7]">
        <div className="p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
            CURRENT WORKSPACE
          </div>
          <div className="mt-1 truncate font-display text-base font-bold text-[#242724]">
            {activeProjObj ? activeProjObj.name : "No Project Selected"}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#5B5E58]">
            {kpis.active_projects ?? 0} Active / {kpis.total_projects ?? 0} Total
          </div>
        </div>
        <div className="p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
            ENVIRONMENT LAB
          </div>
          <div className="mt-1 font-display text-base font-bold text-[#242724]">
            {kpis.running_environments ?? 0} Running Sandbox(es)
          </div>
          <div className="mt-1 font-mono text-[11px] text-[#617568]">
            <Link to="/environments" className="hover:underline">Inspect Lab →</Link>
          </div>
        </div>
        <div className="p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
            SYSTEM HEALTH & DB
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <StatusBadge status={dbStatus?.primary?.status || "unknown"} />
            <span className="font-mono text-xs uppercase text-[#5B5E58]">
              {dbStatus?.primary?.provider || "unconfigured"}
            </span>
          </div>
        </div>
        <div className="p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
            OPERATOR PROFILE
          </div>
          <div className="mt-1 truncate font-display text-base font-bold text-[#242724]">
            {user?.full_name || "Operator"}
          </div>
          <div className="mt-0.5 font-mono text-[11px] uppercase text-[#E66B36]">
            {user?.primary_role}
          </div>
        </div>
      </div>

      {error && <ErrorAlert message={error} onRetry={load} />}
      {loading && <LoadingBlock label="QUERYING CONTROL-ROOM TELEMETRY..." />}

      {!loading && data && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 8 Columns: Active Pipeline + Test Execution Trend */}
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#D3D0C7] pb-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E66B36]">
                    ACTIVE LIFECYCLE PIPELINE
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#242724]">
                    {activeProjObj ? `${activeProjObj.name} (${activeProjObj.language})` : "Platform Execution Matrix"}
                  </h2>
                </div>
                <Link
                  to="/test-execution"
                  className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#242724] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]"
                >
                  <Play className="h-3 w-3" /> Execute Suite
                </Link>
              </div>

              <div className="grid gap-2 sm:grid-cols-4">
                <div className="border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <div className="font-mono text-[10px] uppercase text-[#5B5E58]">01 / ANALYSES</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#242724]">
                    {kpis.ai_recommendations_count ?? 0}
                  </div>
                </div>
                <div className="border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <div className="font-mono text-[10px] uppercase text-[#5B5E58]">02 / PASSED RUNS</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#617568]">
                    {kpis.successful_executions ?? 0}
                  </div>
                </div>
                <div className="border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <div className="font-mono text-[10px] uppercase text-[#5B5E58]">03 / FAILED RUNS</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#B84A3A]">
                    {kpis.failed_executions ?? 0}
                  </div>
                </div>
                <div className="border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <div className="font-mono text-[10px] uppercase text-[#5B5E58]">04 / APPROVAL GATES</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-[#E66B36]">
                    {kpis.pending_approvals ?? 0}
                  </div>
                </div>
              </div>
            </Card>

            <Card>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
                    TEST EXECUTION TELEMETRY
                  </div>
                  <h3 className="font-display text-base font-bold text-[#242724]">
                    Recent Pass / Fail Distribution
                  </h3>
                </div>
                <Link
                  to="/test-reports"
                  className="inline-flex items-center gap-1 font-mono text-[11px] uppercase text-[#242724] hover:text-[#E66B36]"
                >
                  Full Reports <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {data.execution_trend?.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.execution_trend}>
                      <CartesianGrid strokeDasharray="2 2" stroke="#D3D0C7" />
                      <XAxis dataKey="date" stroke="#5B5E58" fontSize={11} />
                      <YAxis stroke="#5B5E58" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#FAF8F4",
                          borderColor: "#242724",
                          color: "#242724",
                          fontFamily: "IBM Plex Mono, monospace",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="passed" fill="#617568" name="Passed" />
                      <Bar dataKey="failed" fill="#B84A3A" name="Failed" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  title="No Test Runs Recorded"
                  description="Run an automated pytest suite on a project to populate live pass/fail metrics."
                  action={
                    <Link
                      to="/test-execution"
                      className="border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs uppercase text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]"
                    >
                      Open Test Console
                    </Link>
                  }
                />
              )}
            </Card>
          </div>

          {/* Right 4 Columns: Release Readiness, Failed Test Alerts & Audit Timeline */}
          <div className="space-y-6 lg:col-span-4">
            <Card>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
                RELEASE READINESS & ALERTS
              </div>
              <div className="mt-3 space-y-3">
                <div className="flex items-center justify-between border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <span className="font-mono text-xs text-[#5B5E58]">DEPLOYMENT RATE</span>
                  <span className="font-mono text-sm font-semibold text-[#242724]">
                    {kpis.deployment_success_rate != null ? `${kpis.deployment_success_rate}%` : "N/A"}
                  </span>
                </div>
                <div className="flex items-center justify-between border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <span className="font-mono text-xs text-[#5B5E58]">FAILED TEST ALERTS</span>
                  <StatusBadge status={(kpis.failed_executions ?? 0) > 0 ? "failed" : "passed"} />
                </div>
                <div className="flex items-center justify-between border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                  <span className="font-mono text-xs text-[#5B5E58]">PENDING APPROVALS</span>
                  <Link to="/releases" className="font-mono text-xs font-semibold text-[#E66B36] hover:underline">
                    {kpis.pending_approvals ?? 0} QUEUED →
                  </Link>
                </div>
              </div>
            </Card>

            <Card>
              <div className="mb-3 flex items-center justify-between">
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
                  AUDIT TIMELINE
                </div>
                <Link to="/system-health" className="font-mono text-[10px] uppercase text-[#E66B36] hover:underline">
                  All Logs
                </Link>
              </div>
              {data.recent_activities?.length > 0 ? (
                <div className="divide-y divide-[#D3D0C7]">
                  {data.recent_activities.map((a: any) => (
                    <div key={a.id} className="py-2.5">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="font-semibold text-[#242724]">{a.action}</span>
                        <span className="text-[#5B5E58]">
                          {new Date(a.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-[#5B5E58]">
                        {a.resource_type} {a.resource_id ? `// ${a.resource_id.slice(0, 8)}` : ""}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-mono text-xs text-[#5B5E58]">No audit activity logged yet.</p>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
