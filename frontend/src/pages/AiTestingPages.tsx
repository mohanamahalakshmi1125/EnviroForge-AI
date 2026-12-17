import React, { useCallback, useEffect, useState } from "react";
import { Cpu, Play, Sparkles } from "lucide-react";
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
} from "../components/ui/Primitives";

export const CodeAnalysisPage: React.FC = () => {
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [changedFiles, setChangedFiles] = useState("src/pricing.py");
  const [analysis, setAnalysis] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadInit = useCallback(async () => {
    try {
      const [pRes, aRes] = await Promise.all([api.get("/projects"), api.get("/ai/analyses")]);
      const items = pRes.data.items || [];
      setProjects(items);
      if (items.length > 0 && !projectId) setProjectId(items[0].id);
      setHistory(aRes.data.items || []);
    } catch (err) {
      setError(formatApiError(err));
    }
  }, [projectId]);

  useEffect(() => {
    loadInit();
  }, [loadInit]);

  const runAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setLoading(true);
    setError("");
    try {
      const files = changedFiles.split(",").map((s) => s.trim()).filter(Boolean);
      const res = await api.post("/ai/analyze", { project_id: projectId, changed_files: files });
      setAnalysis(res.data.analysis);
      loadInit();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        section="04 / CODE INTELLIGENCE WORKBENCH"
        title="Source Impact Analysis"
        subtitle="Deterministic AST dependency mapping, changed module detection, and regression risk scoring"
      />
      {error && <ErrorAlert message={error} />}

      <Card className="mb-6">
        <form onSubmit={runAnalysis} className="grid gap-3 sm:grid-cols-3">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            <option value="">Select project...</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <input
            placeholder="Changed files (e.g. src/pricing.py)"
            value={changedFiles}
            onChange={(e) => setChangedFiles(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <button
            disabled={loading || !projectId}
            className="inline-flex items-center justify-center gap-2 border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724] disabled:opacity-50"
          >
            <Cpu className="h-3.5 w-3.5" />
            {loading ? "ANALYZING AST..." : "Analyze Code Changes"}
          </button>
        </form>
      </Card>

      {analysis && (
        <Card className="mb-6 border-[#242724]">
          <div className="mb-3 flex items-center justify-between border-b border-[#D3D0C7] pb-2">
            <h3 className="font-display text-base font-bold text-[#242724]">Analysis Output</h3>
            <StatusBadge status={analysis.ranking_mode} />
          </div>
          <p className="text-sm text-[#242724] mb-1">{analysis.summary}</p>
          <p className="font-mono text-xs text-[#E66B36] mb-4">{analysis.ml_training_status}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
                Impacted Modules & Regression Risk
              </h4>
              <div className="space-y-2">
                {(analysis.regression_risks || []).map((r: any, idx: number) => (
                  <div key={idx} className="border border-[#D3D0C7] bg-[#F1EEE7] p-3 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-mono font-semibold text-[#242724]">{r.module}</span>
                      <StatusBadge status={r.risk_level} />
                    </div>
                    <p className="mt-1 text-[#5B5E58]">{r.reason}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
                Impacted API Routes
              </h4>
              {(analysis.api_changes || []).length === 0 ? (
                <p className="font-mono text-xs text-[#5B5E58]">No API endpoint definitions directly impacted.</p>
              ) : (
                <div className="space-y-2">
                  {analysis.api_changes.map((ep: any, idx: number) => (
                    <div key={idx} className="border border-[#D3D0C7] bg-[#F1EEE7] p-3 font-mono text-xs text-[#242724]">
                      {ep.route} <span className="text-[#5B5E58]">({ep.file})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      <Card>
        <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
          Analysis History Ledger
        </h3>
        {history.length === 0 ? (
          <EmptyState title="No Analyses Recorded" description="Run a code analysis above to inspect impacted modules." />
        ) : (
          <div className="divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
            {history.map((h) => (
              <div key={h.id} className="p-3 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="font-medium text-[#242724]">{h.summary}</div>
                  <div className="font-mono text-[11px] text-[#5B5E58] mt-0.5">
                    changed: {(h.changed_files || []).join(", ")}
                  </div>
                </div>
                <StatusBadge status={h.ranking_mode} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export const AiRecommendationsPage: React.FC = () => {
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [changedFiles, setChangedFiles] = useState("src/pricing.py");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .get("/projects")
      .then((res) => {
        const items = res.data.items || [];
        setProjects(items);
        if (items.length > 0) setProjectId(items[0].id);
      })
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setInitialLoading(false));
  }, []);

  const fetchSelection = async () => {
    if (!projectId) return;
    setLoading(true);
    setError("");
    try {
      const files = changedFiles.split(",").map((s) => s.trim()).filter(Boolean);
      const res = await api.post("/ai/test-selection", { project_id: projectId, changed_files: files });
      setResult(res.data);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <PageHeader
        section="04 / INTELLIGENT TEST SELECTION"
        title="AI Test Prioritization"
        subtitle="Transparent weighted scoring with explicit AST, route, and failure-history rationale"
      />
      {error && <ErrorAlert message={error} />}
      {initialLoading && <LoadingBlock label="LOADING WORKSPACES..." />}

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-3">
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
            value={changedFiles}
            onChange={(e) => setChangedFiles(e.target.value)}
            placeholder="Changed files"
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          />
          <button
            type="button"
            onClick={fetchSelection}
            disabled={loading || !projectId}
            className="inline-flex items-center justify-center gap-2 border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {loading ? "SCORING SUITES..." : "Recommend Tests"}
          </button>
        </div>
      </Card>

      {result && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#D3D0C7] pb-3">
            <div>
              <div className="font-mono text-xs font-semibold text-[#242724]">
                MODE: <span className="text-[#E66B36] uppercase">{result.ranking_mode}</span>
              </div>
              <div className="font-mono text-[11px] text-[#5B5E58]">{result.ml_training_status}</div>
            </div>
            <div className="font-mono text-xs text-[#242724]">
              EST. DURATION: <strong>{result.total_estimated_duration_sec}s</strong>
            </div>
          </div>
          <div className="space-y-3">
            {(result.recommended_tests || []).map((t: any) => (
              <div key={t.file_path} className="border border-[#D3D0C7] bg-[#F1EEE7] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-sm font-bold text-[#242724]">{t.name}</div>
                    <div className="font-mono text-[11px] text-[#5B5E58]">{t.file_path}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="border border-[#242724] bg-[#FAF8F4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#242724]">
                      RISK {t.risk_score}/100
                    </span>
                    <StatusBadge status={t.priority} />
                  </div>
                </div>
                <ul className="mt-2 list-disc pl-5 text-xs text-[#454842] space-y-0.5">
                  {(t.reasons || []).map((r: string, i: number) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

export const TestExecutionPage: React.FC = () => {
  const [projects, setProjects] = useState<any[]>([]);
  const [envs, setEnvs] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [envId, setEnvId] = useState("");
  const [running, setRunning] = useState(false);
  const [execution, setExecution] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/projects"), api.get("/environments")])
      .then(([pRes, eRes]) => {
        const pItems = pRes.data.items || [];
        setProjects(pItems);
        if (pItems.length > 0) setProjectId(pItems[0].id);
        setEnvs(eRes.data.items || []);
      })
      .catch((err) => setError(formatApiError(err)));
  }, []);

  const runTests = async () => {
    if (!projectId) return;
    setRunning(true);
    setError("");
    try {
      const res = await api.post("/tests/execute", {
        project_id: projectId,
        environment_id: envId || undefined,
        framework: "pytest",
      });
      setExecution(res.data.execution);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <PageHeader
        section="05 / TEST OPERATIONS CONSOLE"
        title="Automated Test Execution"
        subtitle="Runs real pytest suites inside isolated workspace copies and captures JUnit diagnostics"
      />
      {error && <ErrorAlert message={error} />}

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select
            value={envId}
            onChange={(e) => setEnvId(e.target.value)}
            className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs text-[#242724]"
          >
            <option value="">Isolated Local Temp Sandbox</option>
            {envs.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name} ({ev.execution_mode})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={runTests}
            disabled={running || !projectId}
            className="inline-flex items-center justify-center gap-2 border border-[#242724] bg-[#617568] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? "EXECUTING PYTEST..." : "Execute Test Suite"}
          </button>
        </div>
      </Card>

      {execution && (
        <div className="space-y-4">
          <SuccessAlert
            message={`Execution ${execution.status.toUpperCase()}: ${execution.passed_tests}/${execution.total_tests} passed in ${execution.duration_seconds}s`}
          />
          <Card>
            <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#E66B36]">
              AI FAILURE & EXECUTION DIAGNOSTIC
            </div>
            <p className="text-sm text-[#242724] mb-4">{execution.ai_failure_summary}</p>
            <ExpandableLogPanel title="Pytest Stdout / Stderr Stream" content={execution.logs} defaultOpen />
          </Card>
        </div>
      )}
    </div>
  );
};

export const TestReportsPage: React.FC = () => {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/tests/history")
      .then((res) => setHistory(res.data.items || []))
      .catch((err) => setError(formatApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        section="05 / JUNIT REPORTS"
        title="Test Reports & Execution History"
        subtitle="Verified test case durations, outcomes, and failure tracebacks"
      />
      {error && <ErrorAlert message={error} />}
      {loading ? (
        <LoadingBlock label="LOADING JUNIT EXECUTION LEDGER..." />
      ) : history.length === 0 ? (
        <EmptyState title="No Test Reports Yet" description="Execute tests from Test Operations to generate reports." />
      ) : (
        <div className="space-y-4">
          {history.map((ex) => (
            <Card key={ex.id}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D3D0C7] pb-2.5 mb-3">
                <div>
                  <span className="font-mono text-sm font-semibold text-[#242724]">
                    RUN #{ex.id.slice(0, 8)}
                  </span>
                  <span className="ml-3 font-mono text-xs text-[#5B5E58]">
                    {ex.passed_tests}/{ex.total_tests} passed // {ex.duration_seconds}s
                  </span>
                </div>
                <StatusBadge status={ex.status} />
              </div>
              <p className="text-xs text-[#5B5E58] mb-3">{ex.ai_failure_summary}</p>
              <div className="overflow-x-auto border border-[#D3D0C7] bg-[#F1EEE7]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#D3D0C7] bg-[#E7E5DD] font-mono text-[11px] uppercase text-[#5B5E58]">
                    <tr>
                      <th className="px-3 py-2">Test Case</th>
                      <th className="px-3 py-2">Outcome</th>
                      <th className="px-3 py-2">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D3D0C7]">
                    {(ex.results || []).map((r: any) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-mono text-[#242724]">{r.test_name}</td>
                        <td className="px-3 py-2"><StatusBadge status={r.outcome} /></td>
                        <td className="px-3 py-2 font-mono text-[#5B5E58]">{r.duration_seconds}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
