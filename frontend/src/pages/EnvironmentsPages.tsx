import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Play, Server, Square, Trash2, Workflow } from "lucide-react";
import { api, formatApiError } from "../api/client";
import {
  Card,
  EmptyState,
  ErrorAlert,
  ExpandableLogPanel,
  LoadingBlock,
  PageHeader,
  StatusBadge,
} from "../components/ui/Primitives";

export const EnvironmentsPage: React.FC = () => {
  const [envs, setEnvs] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [caps, setCaps] = useState<any>(null);
  const [projectId, setProjectId] = useState("");
  const [name, setName] = useState("isolated-qa-env");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [eRes, pRes, cRes] = await Promise.all([
        api.get("/environments"),
        api.get("/projects"),
        api.get("/environments/infrastructure"),
      ]);
      setEnvs(eRes.data.items || []);
      const pItems = pRes.data.items || [];
      setProjects(pItems);
      if (pItems.length > 0 && !projectId) setProjectId(pItems[0].id);
      setCaps(cRes.data);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const createEnv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    try {
      await api.post("/environments", { project_id: projectId, name, orchestrator_type: "docker" });
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  const act = async (id: string, action: "start" | "stop" | "cleanup") => {
    try {
      await api.post(`/environments/${id}/${action}`);
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="06 / ENVIRONMENT LAB"
        title="Isolated Test Environments"
        subtitle="Container orchestration and Kubernetes manifests with explicit DEMO mode when Docker is stopped"
      />
      {error && <ErrorAlert message={error} />}

      {caps && (
        <Card className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#E66B36]" />
              <span className="font-mono font-semibold uppercase text-[#242724]">Orchestrator Mode:</span>
              <StatusBadge status={caps.default_mode} />
            </div>
            <span className="font-mono text-[#5B5E58]">
              {caps.docker?.available
                ? `Docker Engine v${caps.docker.server_version} active`
                : `Docker Daemon Offline (${caps.docker?.reason || "not running"}) — DEMO mode + K8s YAML active`}
            </span>
          </div>
        </Card>
      )}

      <Card className="mb-6">
        <form onSubmit={createEnv} className="grid gap-3 sm:grid-cols-3">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Environment name"
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <button
            disabled={!projectId}
            className="border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36] disabled:opacity-50"
          >
            Provision Environment
          </button>
        </form>
      </Card>

      {loading ? (
        <LoadingBlock label="QUERYING ENVIRONMENT SANDBOXES..." />
      ) : envs.length === 0 ? (
        <EmptyState title="No Environments Active" description="Provision an isolated test environment above." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {envs.map((ev) => (
            <Card key={ev.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link to={`/environments/${ev.id}`} className="font-display text-base font-bold text-[#242724] hover:text-[#E66B36]">
                    {ev.name}
                  </Link>
                  <div className="font-mono text-[11px] text-[#5B5E58]">
                    {ev.env_code} // {ev.image} ({ev.cpu_limit} CPU / {ev.memory_limit})
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <StatusBadge status={ev.execution_mode} />
                  <StatusBadge status={ev.status} />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#D3D0C7] pt-3">
                <button
                  type="button"
                  onClick={() => act(ev.id, "start")}
                  className="inline-flex items-center gap-1 border border-[#617568] px-2.5 py-1 font-mono text-[11px] uppercase text-[#334339] hover:bg-[#617568] hover:text-white"
                >
                  <Play className="h-3 w-3" /> Start
                </button>
                <button
                  type="button"
                  onClick={() => act(ev.id, "stop")}
                  className="inline-flex items-center gap-1 border border-[#D5A34B] px-2.5 py-1 font-mono text-[11px] uppercase text-[#7A591C] hover:bg-[#D5A34B] hover:text-white"
                >
                  <Square className="h-3 w-3" /> Stop
                </button>
                <button
                  type="button"
                  onClick={() => act(ev.id, "cleanup")}
                  className="inline-flex items-center gap-1 border border-[#B84A3A] px-2.5 py-1 font-mono text-[11px] uppercase text-[#B84A3A] hover:bg-[#B84A3A] hover:text-white"
                >
                  <Trash2 className="h-3 w-3" /> Cleanup
                </button>
                <Link
                  to={`/environments/${ev.id}`}
                  className="ml-auto font-mono text-[11px] uppercase text-[#242724] hover:text-[#E66B36] self-center"
                >
                  K8s Manifest & Logs →
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const EnvironmentDetailsPage: React.FC = () => {
  const { id } = useParams();
  const [env, setEnv] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get(`/environments/${id}`)
      .then((res) => setEnv(res.data.environment))
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingBlock label="LOADING ENVIRONMENT DIAGNOSTICS..." />;
  if (!env) return <ErrorAlert message={error || "Environment not found"} />;

  return (
    <div>
      <PageHeader
        section="06 / ENVIRONMENT SPECIFICATION"
        title={env.name}
        subtitle={`Environment ID: ${env.env_code} (${env.execution_mode})`}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <ExpandableLogPanel title="Provisioning Logs" content={env.logs} defaultOpen />
        <ExpandableLogPanel title="Generated Kubernetes Job Manifest" content={env.k8s_manifest} defaultOpen />
      </div>
    </div>
  );
};

export const MicroservicesPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/monitoring/services")
      .then((res) => setData(res.data))
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        section="06 / MICROSERVICE MESH"
        title="Microservice Integration & Topology"
        subtitle="Live HTTP health verification across React, Express Gateway, FastAPI, Spring Boot, and PostgreSQL"
      />
      {error && <ErrorAlert message={error} />}
      {loading ? (
        <LoadingBlock label="PROBING SERVICE MESH ENDPOINTS..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
              Service Health Probes
            </h3>
            <div className="divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
              {(data?.services || []).map((s: any) => (
                <div key={s.name} className="flex items-center justify-between p-3 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-[#242724]">{s.name}</div>
                    <div className="font-mono text-[11px] text-[#5B5E58]">
                      {s.role} // {s.url}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.latency_ms != null && <span className="font-mono text-[#5B5E58]">{s.latency_ms}ms</span>}
                    <StatusBadge status={s.status} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h3 className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
              <Workflow className="h-4 w-4 text-[#E66B36]" />
              Service Dependency Matrix
            </h3>
            <div className="space-y-2">
              {(data?.edges || []).map((e: any, idx: number) => (
                <div
                  key={idx}
                  className="flex items-center justify-between border border-[#D3D0C7] bg-[#F1EEE7] p-3 font-mono text-xs"
                >
                  <span className="font-semibold text-[#242724]">{e.from}</span>
                  <span className="text-[#E66B36]">── {e.protocol} ──▶</span>
                  <span className="font-semibold text-[#617568]">{e.to}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
