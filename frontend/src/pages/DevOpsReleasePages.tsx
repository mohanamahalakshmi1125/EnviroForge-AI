import React, { useCallback, useEffect, useState } from "react";
import { Check, Play, Rocket, RotateCcw, X } from "lucide-react";
import { api, formatApiError } from "../api/client";
import {
  Card,
  EmptyState,
  ErrorAlert,
  ExpandableLogPanel,
  LoadingBlock,
  PageHeader,
  StatusBadge,
  SuccessAlert,
  useToast,
} from "../components/ui/Primitives";

export const PipelinesPage: React.FC = () => {
  const [pipelines, setPipelines] = useState<any[]>([]);
  const [executions, setExecutions] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [name, setName] = useState("Release Verification Pipeline");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pipeRes, projRes] = await Promise.all([api.get("/pipelines"), api.get("/projects")]);
      setPipelines(pipeRes.data.pipelines || []);
      setExecutions(pipeRes.data.executions || []);
      const pItems = projRes.data.items || [];
      setProjects(pItems);
      if (pItems.length > 0 && !projectId) setProjectId(pItems[0].id);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const createPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    try {
      await api.post("/pipelines", { project_id: projectId, name, require_prod_approval: true });
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  const runPipeline = async (id: string) => {
    try {
      await api.post(`/pipelines/${id}/execute`);
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="09 / CI/CD PIPELINES"
        title="Pipeline Orchestration"
        subtitle="Development → Testing → Staging → Production with automated test & approval gates"
      />
      {error && <ErrorAlert message={error} />}

      <Card className="mb-6">
        <form onSubmit={createPipeline} className="grid gap-3 sm:grid-cols-3">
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
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <button
            disabled={!projectId}
            className="border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36] disabled:opacity-50"
          >
            Create Pipeline
          </button>
        </form>
      </Card>

      {loading ? (
        <LoadingBlock label="LOADING PIPELINE DEFINITIONS..." />
      ) : pipelines.length === 0 ? (
        <EmptyState title="No Pipelines Configured" description="Create a CI/CD pipeline above." />
      ) : (
        <div className="space-y-4">
          {pipelines.map((p) => (
            <Card key={p.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-display text-base font-bold text-[#242724]">{p.name}</div>
                  <div className="font-mono text-xs text-[#5B5E58]">
                    Stages: {(p.stages || []).join(" → ")} // {p.workflow_file}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => runPipeline(p.id)}
                  className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#617568] px-3 py-1.5 font-mono text-xs font-semibold uppercase text-white hover:bg-[#242724]"
                >
                  <Play className="h-3.5 w-3.5" /> Run Pipeline
                </button>
              </div>
            </Card>
          ))}

          {executions.length > 0 && (
            <Card>
              <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
                Stage Execution Matrix
              </h3>
              <div className="space-y-3">
                {executions.map((ex) => (
                  <div key={ex.id} className="border border-[#D3D0C7] bg-[#F1EEE7] p-3">
                    <div className="flex items-center justify-between text-xs mb-2.5">
                      <span className="font-mono text-[#242724]">
                        Run {ex.id.slice(0, 8)} // Stage: {ex.current_stage}
                      </span>
                      <StatusBadge status={ex.status} />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-4">
                      {(ex.stage_results || []).map((sr: any) => (
                        <div key={sr.stage} className="border border-[#D3D0C7] bg-[#FAF8F4] p-2.5 text-xs">
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-mono font-semibold text-[#242724]">{sr.stage}</span>
                            <StatusBadge status={sr.status} />
                          </div>
                          <div className="text-[11px] text-[#5B5E58]">{sr.detail}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};

export const ReleasesPage: React.FC = () => {
  const { notify } = useToast();
  const [releases, setReleases] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [executions, setExecutions] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [executionId, setExecutionId] = useState("");
  const [version, setVersion] = useState("v1.0.0");
  const [targetStage, setTargetStage] = useState("Production");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, pRes, eRes] = await Promise.all([
        api.get("/releases"),
        api.get("/projects"),
        api.get("/tests/history"),
      ]);
      setReleases(rRes.data.items || []);
      const pItems = pRes.data.items || [];
      setProjects(pItems);
      if (pItems.length > 0 && !projectId) setProjectId(pItems[0].id);
      const eItems = eRes.data.items || [];
      setExecutions(eItems);
      if (eItems.length > 0 && !executionId) setExecutionId(eItems[0].id);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [projectId, executionId]);

  useEffect(() => {
    load();
  }, [load]);

  const createRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await api.post("/releases", {
        project_id: projectId,
        version,
        execution_id: executionId || undefined,
        target_stage: targetStage,
      });
      setMsg(`Release ${version} created and queued for approval.`);
      notify(`Release ${version} queued`, "success");
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  const handleAction = async (id: string, action: "approve" | "reject" | "deploy") => {
    setError("");
    setMsg("");
    try {
      await api.post(`/releases/${id}/${action}`);
      setMsg(`Release ${action} succeeded.`);
      notify(`Release ${action} verified`, "success");
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="09 / RELEASE CONTROL"
        title="Release Approval & Policy Gates"
        subtitle="Role-authorized release approval and policy-enforced deployment verification"
      />
      {error && <ErrorAlert message={error} />}
      {msg && <SuccessAlert message={msg} />}

      <Card className="mb-6">
        <form onSubmit={createRelease} className="grid gap-3 sm:grid-cols-5">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input
            required
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="v1.0.0"
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <select
            value={executionId}
            onChange={(e) => setExecutionId(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            <option value="">No linked test run</option>
            {executions.map((ex) => (
              <option key={ex.id} value={ex.id}>
                Test {ex.id.slice(0, 6)} ({ex.status})
              </option>
            ))}
          </select>
          <select
            value={targetStage}
            onChange={(e) => setTargetStage(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            <option>Staging</option>
            <option>Production</option>
          </select>
          <button
            disabled={!projectId}
            className="border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724] disabled:opacity-50"
          >
            Create Release
          </button>
        </form>
      </Card>

      {loading ? (
        <LoadingBlock label="LOADING RELEASE CANDIDATES..." />
      ) : releases.length === 0 ? (
        <EmptyState title="No Release Candidates" description="Create a release candidate linked to a passing test execution." />
      ) : (
        <div className="space-y-3">
          {releases.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-base font-bold text-[#242724]">{r.version}</span>
                  <StatusBadge status={r.target_stage} />
                  <StatusBadge status={r.test_approval_status} />
                  <StatusBadge status={r.deployment_status} />
                </div>
                <div className="mt-1 font-mono text-xs text-[#5B5E58]">{r.artifact_ref}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleAction(r.id, "approve")}
                  className="inline-flex items-center gap-1 border border-[#617568] px-3 py-1.5 font-mono text-xs uppercase text-[#334339] hover:bg-[#617568] hover:text-white"
                >
                  <Check className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(r.id, "reject")}
                  className="inline-flex items-center gap-1 border border-[#B84A3A] px-3 py-1.5 font-mono text-xs uppercase text-[#B84A3A] hover:bg-[#B84A3A] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" /> Reject
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(r.id, "deploy")}
                  className="inline-flex items-center gap-1 border border-[#242724] bg-[#242724] px-3 py-1.5 font-mono text-xs uppercase text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]"
                >
                  <Rocket className="h-3.5 w-3.5" /> Deploy
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const DeploymentHistoryPage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/deployments")
      .then((res) => setItems(res.data.items || []))
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        section="10 / DEPLOYMENT CENTER"
        title="Deployment Timeline & Verification"
        subtitle="Audited deployment records and post-deploy health check logs"
      />
      {error && <ErrorAlert message={error} />}
      {loading ? (
        <LoadingBlock label="LOADING DEPLOYMENT TIMELINE..." />
      ) : items.length === 0 ? (
        <EmptyState title="No Deployments Recorded" description="Approve and deploy a release to populate deployment history." />
      ) : (
        <div className="space-y-4">
          {items.map((d) => (
            <Card key={d.id}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="font-mono text-sm font-semibold text-[#242724]">
                  STAGE: {d.environment_stage} // RELEASE {d.release_id.slice(0, 8)}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={d.health_verified ? "verified" : "unverified"} />
                  <StatusBadge status={d.status} />
                </div>
              </div>
              <ExpandableLogPanel title="Deployment Verification Log" content={d.logs} />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const RollbackManagementPage: React.FC = () => {
  const [releases, setReleases] = useState<any[]>([]);
  const [rollbacks, setRollbacks] = useState<any[]>([]);
  const [releaseId, setReleaseId] = useState("");
  const [reason, setReason] = useState("Elevated error rate detected after deploy");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [relRes, rbRes] = await Promise.all([api.get("/releases"), api.get("/rollbacks")]);
      const deployed = (relRes.data.items || []).filter((r: any) => r.deployment_status === "deployed");
      setReleases(deployed);
      if (deployed.length > 0 && !releaseId) setReleaseId(deployed[0].id);
      setRollbacks(rbRes.data.items || []);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [releaseId]);

  useEffect(() => {
    load();
  }, [load]);

  const triggerRollback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseId) return;
    setError("");
    setMsg("");
    try {
      await api.post(`/releases/${releaseId}/rollback`, { reason });
      setMsg("Rollback executed and post-rollback health verified.");
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="11 / ROLLBACK OPERATIONS"
        title="Controlled Artifact Rollback"
        subtitle="Verify previous safe artifact state and log post-rollback health checks"
      />
      {error && <ErrorAlert message={error} />}
      {msg && <SuccessAlert message={msg} />}

      <Card className="mb-6">
        <form onSubmit={triggerRollback} className="grid gap-3 sm:grid-cols-3">
          <select
            value={releaseId}
            onChange={(e) => setReleaseId(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            <option value="">Select deployed release...</option>
            {releases.map((r) => (
              <option key={r.id} value={r.id}>
                {r.version} ({r.target_stage})
              </option>
            ))}
          </select>
          <input
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Rollback justification"
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <button
            disabled={!releaseId}
            className="inline-flex items-center justify-center gap-2 border border-[#242724] bg-[#B84A3A] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Execute Rollback
          </button>
        </form>
      </Card>

      <Card>
        <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
          Rollback History Ledger
        </h3>
        {loading ? (
          <LoadingBlock label="LOADING ROLLBACK LEDGER..." />
        ) : rollbacks.length === 0 ? (
          <EmptyState title="No Rollbacks Triggered" description="Deployed releases can be safely rolled back from here." />
        ) : (
          <div className="divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
            {rollbacks.map((rb) => (
              <div key={rb.id} className="flex items-center justify-between p-3 text-xs">
                <div>
                  <div className="font-mono font-semibold text-[#242724]">Release {rb.release_id.slice(0, 8)}</div>
                  <div className="text-[#5B5E58]">{rb.reason}</div>
                </div>
                <StatusBadge status={rb.verified_healthy ? "verified" : rb.status} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
