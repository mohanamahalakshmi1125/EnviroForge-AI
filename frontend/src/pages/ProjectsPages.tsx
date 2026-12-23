import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, FolderGit2, GitBranch, Loader2, Play, Plus, Search, Trash2, Unlink, Upload } from "lucide-react";
import { api, formatApiError } from "../api/client";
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

export const ProjectsPage: React.FC = () => {
  const { notify } = useToast();
  const [projects, setProjects] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    language: "Python",
    framework: "FastAPI / Pytest",
    initialize_sample_workspace: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/projects", { params: search ? { search } : {} });
      setProjects(res.data.items || []);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  const createProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.post("/projects", form);
      notify(`Project "${form.name}" created`, "success");
      setForm({
        name: "",
        description: "",
        language: "Python",
        framework: "FastAPI / Pytest",
        initialize_sample_workspace: true,
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="02 / WORKSPACE DIRECTORY"
        title="Projects"
        subtitle="Repository-backed engineering workspaces, branch tracking, and release policies"
        actions={
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Project
          </button>
        }
      />

      {error && <ErrorAlert message={error} onRetry={load} />}

      {showForm && (
        <Card className="mb-6 border-[#242724]">
          <div className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#E66B36]">
            INITIALIZE NEW PROJECT WORKSPACE
          </div>
          <form onSubmit={createProject} className="grid gap-4 sm:grid-cols-2">
            <input
              required
              placeholder="Project Name (e.g. Checkout Service)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            />
            <input
              placeholder="Language (Python, TypeScript, Java)"
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
              className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            />
            <input
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="sm:col-span-2 border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            />
            <label className="flex items-center gap-2 font-mono text-xs text-[#242724]">
              <input
                type="checkbox"
                checked={form.initialize_sample_workspace}
                onChange={(e) => setForm({ ...form, initialize_sample_workspace: e.target.checked })}
              />
              Initialize runnable sample microservice workspace & pytest suite
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="border border-[#D3D0C7] bg-[#F1EEE7] px-4 py-2 font-mono text-xs uppercase text-[#5B5E58]"
              >
                Cancel
              </button>
              <button className="border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs font-semibold uppercase text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]">
                Save Project
              </button>
            </div>
          </form>
        </Card>
      )}

      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#5B5E58]" />
          <input
            placeholder="Filter workspaces..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full border border-[#D3D0C7] bg-[#FAF8F4] pl-9 pr-3 py-2 font-mono text-xs text-[#242724]"
          />
        </div>
      </div>

      {loading ? (
        <LoadingBlock label="QUERYING PROJECT REGISTRY..." />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No Workspaces Registered"
          description="Create your first project with the sample microservice workspace to run AST analysis and automated tests."
          action={
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="border border-[#242724] bg-[#242724] px-4 py-2 font-mono text-xs uppercase text-[#F1EEE7] hover:bg-[#E66B36]"
            >
              Create Project
            </button>
          }
        />
      ) : (
        <div className="overflow-x-auto border border-[#D3D0C7] bg-[#FAF8F4]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D3D0C7] bg-[#E7E5DD] font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              <tr>
                <th className="px-4 py-3">Workspace</th>
                <th className="px-4 py-3">Stack</th>
                <th className="px-4 py-3">Repositories</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D3D0C7]">
              {projects.map((p) => (
                <tr key={p.id} className="hover:bg-[#F1EEE7]/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <FolderGit2 className="h-4 w-4 text-[#E66B36]" />
                      <Link to={`/projects/${p.id}`} className="font-display text-sm font-bold text-[#242724] hover:text-[#E66B36]">
                        {p.name}
                      </Link>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#5B5E58]">
                      slug: {p.slug} — {p.description || "No description"}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[#242724]">
                    {p.language} {p.framework ? `/ ${p.framework}` : ""}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#5B5E58]">
                    {(p.repositories || []).length} connected
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/projects/${p.id}`}
                      className="border border-[#242724] px-2.5 py-1 font-mono text-[11px] uppercase text-[#242724] hover:bg-[#242724] hover:text-[#F1EEE7]"
                    >
                      Open →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const ProjectDetailsPage: React.FC = () => {
  const { id } = useParams();
  const { notify } = useToast();
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/projects/${id}`);
      setProject(res.data.project);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUploadZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setError("");
    setMsg("");
    setActionLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post(`/projects/${id}/upload-zip`, fd);
      setMsg(`Archive extracted. Discovered ${res.data.discovered_tests} test file(s).`);
      notify("Archive extracted safely", "success");
      load();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setActionLoading(false);
    }
  };

  const quickRunPipeline = async () => {
    if (!id) return;
    setActionLoading(true);
    setError("");
    setMsg("");
    try {
      const a = await api.post("/ai/analyze", { project_id: id, changed_files: ["src/pricing.py"] });
      const env = await api.post("/environments", { project_id: id, name: `env-${project.slug}` });
      const ex = await api.post("/tests/execute", {
        project_id: id,
        environment_id: env.data.environment.id,
        analysis_id: a.data.analysis.id,
      });
      setMsg(
        `Lifecycle complete: Analysis (${a.data.analysis.affected_modules.length} module(s)) -> Env ${env.data.environment.env_code} (${env.data.environment.execution_mode}) -> Pytest ${ex.data.execution.passed_tests}/${ex.data.execution.total_tests} passed.`
      );
      notify("End-to-end verification sequence completed", "success");
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <LoadingBlock label="LOADING WORKSPACE SPEC..." />;
  if (!project) return <ErrorAlert message={error || "Project not found"} />;

  return (
    <div>
      <PageHeader
        section="02 / WORKSPACE SPECIFICATION"
        title={project.name}
        subtitle={project.description || "Project Workspace & Orchestration"}
        actions={
          <button
            type="button"
            disabled={actionLoading}
            onClick={quickRunPipeline}
            className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {actionLoading ? "EXECUTING SEQUENCE..." : "Analyze + Provision + Run Tests"}
          </button>
        }
      />

      {error && <ErrorAlert message={error} />}
      {msg && <SuccessAlert message={msg} />}

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-wider text-[#E66B36]">
            REPOSITORY METADATA
          </div>
          <dl className="divide-y divide-[#D3D0C7] text-xs">
            <div className="flex justify-between py-2.5">
              <dt className="font-mono uppercase text-[#5B5E58]">Slug</dt>
              <dd className="font-mono font-medium text-[#242724]">{project.slug}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="font-mono uppercase text-[#5B5E58]">Language</dt>
              <dd className="font-mono text-[#242724]">{project.language}</dd>
            </div>
            <div className="flex justify-between py-2.5 gap-4">
              <dt className="font-mono uppercase text-[#5B5E58]">Workspace Path</dt>
              <dd className="font-mono text-[#242724] truncate max-w-xs">{project.workspace_path || "None"}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="font-mono uppercase text-[#5B5E58]">Release Policy</dt>
              <dd className="font-mono text-[#242724]">
                Min Pass: {project.release_policy?.min_pass_rate ?? 100}% | Approval:{" "}
                {String(project.release_policy?.require_approval ?? true)}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="lg:col-span-6">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#E66B36]">
            SOURCE INGESTION (.ZIP)
          </div>
          <p className="mb-3 text-xs text-[#5B5E58]">
            Upload an authorized codebase archive if GitHub credentials are absent. Path traversal is blocked.
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 border border-[#242724] bg-[#F1EEE7] px-4 py-2 font-mono text-xs font-medium uppercase text-[#242724] hover:bg-[#E7E5DD]">
            <Upload className="h-3.5 w-3.5 text-[#E66B36]" />
            <span>Select .zip Archive</span>
            <input type="file" accept=".zip" onChange={handleUploadZip} className="hidden" />
          </label>
          <div className="mt-5 border-t border-[#D3D0C7] pt-4">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="font-mono text-[11px] uppercase text-[#5B5E58]">Connected Repositories</h4>
              <Link to="/repositories" className="font-mono text-[11px] text-[#E66B36] hover:underline">
                Connect GitHub Repos →
              </Link>
            </div>
            {project.repositories?.length > 0 ? (
              <div className="space-y-1.5">
                {project.repositories.map((r: any) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[#242724] font-semibold">{r.full_name}</span>
                      <span className="ml-2 text-[11px] text-[#5B5E58]">({r.provider})</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={r.default_branch} />
                      <button
                        type="button"
                        onClick={async () => {
                          setError("");
                          setMsg("");
                          try {
                            await api.delete(`/projects/${id}/repositories/${r.id}`);
                            notify(`Disconnected ${r.full_name}`, "success");
                            load();
                          } catch (err) {
                            setError(formatApiError(err));
                          }
                        }}
                        title="Disconnect repository"
                        className="inline-flex items-center gap-1 border border-[#B84A3A]/50 px-2 py-0.5 font-mono text-[10px] uppercase text-[#B84A3A] hover:bg-[#B84A3A] hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" /> Disconnect
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="font-mono text-xs text-[#5B5E58]">No repositories connected yet.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

export const RepositoriesPage: React.FC = () => {
  const { notify } = useToast();
  const [ghStatus, setGhStatus] = useState<any>(null);
  const [repos, setRepos] = useState<any[]>([]);
  const [projectRepos, setProjectRepos] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedRemoteNames, setSelectedRemoteNames] = useState<string[]>([]);
  const [remoteSearch, setRemoteSearch] = useState("");
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [connectingKey, setConnectingKey] = useState<string | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [bulkConnecting, setBulkConnecting] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (preserveSessionRepos = false) => {
    setLoading(true);
    setError("");
    try {
      const [sRes, rRes, pRes] = await Promise.all([
        api.get("/github/status"),
        api.get("/github/repositories"),
        api.get("/projects"),
      ]);
      setGhStatus(sRes.data);
      const fetchedRemote = rRes.data.github?.repositories || [];
      if (!preserveSessionRepos || fetchedRemote.length > 0) {
        setRepos(fetchedRemote);
      }
      setProjectRepos(rRes.data.connected_project_repositories || []);
      const projItems = pRes.data.items || [];
      setProjects(projItems);
      setSelectedProjectId((prev) => {
        if (prev && projItems.some((p: any) => p.id === prev)) return prev;
        return projItems.length > 0 ? projItems[0].id : "";
      });
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const connectGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const res = await api.post("/github/connect", { access_token: token || undefined });
      if (res.data.connected) {
        const count = (res.data.repositories || []).length;
        setMsg(`Connected to GitHub API. Loaded ${count} repositories.`);
        setRepos(res.data.repositories || []);
        await load(true);
      } else {
        setError(res.data.message || res.data.error || "GitHub connection failed");
        await load(false);
      }
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;
  const attachedToSelectedSet = new Set(
    projectRepos
      .filter((r) => !selectedProjectId || r.project_id === selectedProjectId)
      .map((r) => String(r.full_name).toLowerCase())
  );
  const visibleWorkspaceRepos = selectedProjectId
    ? projectRepos.filter((r) => r.project_id === selectedProjectId)
    : projectRepos;

  const filteredRemoteRepos = repos.filter((r) => {
    if (!remoteSearch.trim()) return true;
    const q = remoteSearch.toLowerCase();
    return (
      String(r.full_name || "").toLowerCase().includes(q) ||
      String(r.language || "").toLowerCase().includes(q)
    );
  });

  const toggleSelectRemote = (fullName: string) => {
    setSelectedRemoteNames((prev) =>
      prev.includes(fullName) ? prev.filter((name) => name !== fullName) : [...prev, fullName]
    );
  };

  const attachSingleRepository = async (repo: any) => {
    if (!selectedProjectId) {
      setError("Create or select a target project workspace before connecting a repository.");
      return;
    }
    setError("");
    setMsg("");
    setConnectingKey(repo.full_name);
    try {
      await api.post(`/projects/${selectedProjectId}/repositories`, {
        provider: "github",
        full_name: repo.full_name,
        clone_url: repo.clone_url || repo.html_url || null,
        default_branch: repo.default_branch || "main",
      });
      const successText = `Attached '${repo.full_name}' to workspace '${selectedProject?.name || selectedProjectId}'.`;
      setMsg(successText);
      notify(successText, "success");
      setSelectedRemoteNames((prev) => prev.filter((n) => n !== repo.full_name));
      await load(true);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setConnectingKey(null);
    }
  };

  const attachSelectedRepositories = async () => {
    if (!selectedProjectId) {
      setError("Create or select a target project workspace before connecting repositories.");
      return;
    }
    const targets = repos.filter(
      (r) =>
        selectedRemoteNames.includes(r.full_name) &&
        !attachedToSelectedSet.has(String(r.full_name).toLowerCase())
    );
    if (targets.length === 0) {
      setError("Select one or more unattached repositories first.");
      return;
    }
    setBulkConnecting(true);
    setError("");
    setMsg("");
    let attachedCount = 0;
    const errors: string[] = [];
    for (const repo of targets) {
      try {
        await api.post(`/projects/${selectedProjectId}/repositories`, {
          provider: "github",
          full_name: repo.full_name,
          clone_url: repo.clone_url || repo.html_url || null,
          default_branch: repo.default_branch || "main",
        });
        attachedCount += 1;
      } catch (err) {
        errors.push(`${repo.full_name}: ${formatApiError(err)}`);
      }
    }
    setSelectedRemoteNames([]);
    if (attachedCount > 0) {
      const successText = `Connected ${attachedCount} repository(ies) to '${selectedProject?.name || selectedProjectId}'.`;
      setMsg(successText);
      notify(successText, "success");
    }
    if (errors.length > 0) {
      setError(errors.join(" | "));
    }
    setBulkConnecting(false);
    await load(true);
  };

  const disconnectRepo = async (repo: any) => {
    setError("");
    setMsg("");
    setDisconnectingId(repo.id);
    try {
      const res = await api.delete(`/projects/${repo.project_id}/repositories/${repo.id}`);
      const text = res.data?.message || `Disconnected '${repo.full_name}'.`;
      setMsg(text);
      notify(text, "success");
      await load(true);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setDisconnectingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        section="03 / SOURCE CONNECTIVITY"
        title="Repository Connections"
        subtitle="Authenticate GitHub access and attach remote repositories to your active workspace"
      />
      {error && <ErrorAlert message={error} onRetry={() => load(true)} />}
      {msg && <SuccessAlert message={msg} />}

      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <GitBranch className="h-4 w-4 text-[#E66B36]" />
              <h3 className="font-display text-base font-bold text-[#242724]">GitHub API Connector</h3>
              <StatusBadge status={ghStatus?.configured ? "connected" : "unconfigured"} />
            </div>
            <p className="mt-1 font-mono text-xs text-[#5B5E58]">
              {ghStatus?.configured
                ? `Auth Mode: ${ghStatus.auth_mode}`
                : "No GitHub token in backend .env. Connect below or use Sample/ZIP workspaces."}
            </p>
          </div>
          <form onSubmit={connectGitHub} className="flex flex-wrap gap-2">
            <input
              type="password"
              placeholder="Optional GitHub PAT (ghp_...)"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-1.5 font-mono text-xs text-[#242724]"
            />
            <button className="border border-[#242724] bg-[#242724] px-4 py-1.5 font-mono text-xs uppercase text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]">
              Test & Connect
            </button>
          </form>
        </div>
      </Card>

      {/* Target Workspace Selector */}
      <Card className="mb-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#E66B36]">
              TARGET WORKSPACE
            </div>
            <p className="mt-0.5 text-xs text-[#5B5E58]">
              Select the EnviroForge project workspace to attach or disconnect GitHub repositories.
            </p>
          </div>
          {projects.length === 0 ? (
            <Link
              to="/projects"
              className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#E66B36] px-4 py-2 font-mono text-xs font-semibold uppercase text-white hover:bg-[#242724]"
            >
              <Plus className="h-3.5 w-3.5" /> Create Workspace First
            </Link>
          ) : (
            <select
              aria-label="Target workspace project"
              value={selectedProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setSelectedRemoteNames([]);
              }}
              className="min-w-[240px] border border-[#242724] bg-[#F1EEE7] px-3 py-2 font-mono text-xs font-medium text-[#242724]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.slug})
                </option>
              ))}
            </select>
          )}
        </div>
      </Card>

      {loading ? (
        <LoadingBlock label="INSPECTING REPOSITORY CONNECTIONS..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
                Workspace Repositories ({visibleWorkspaceRepos.length})
              </h3>
              {selectedProject && (
                <span className="font-mono text-[11px] text-[#5B5E58]">
                  Workspace: <strong className="text-[#242724]">{selectedProject.name}</strong>
                </span>
              )}
            </div>
            {visibleWorkspaceRepos.length === 0 ? (
              <p className="font-mono text-xs text-[#5B5E58]">
                {selectedProject
                  ? `No repositories attached to '${selectedProject.name}' yet. Select a repository on the right to connect.`
                  : "No project repositories attached yet."}
              </p>
            ) : (
              <div className="divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
                {visibleWorkspaceRepos.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-mono font-semibold text-[#242724]">{r.full_name}</div>
                      <div className="font-mono text-[11px] text-[#5B5E58]">
                        {r.provider} // branch: {r.default_branch}
                        {r.project_name ? ` // project: ${r.project_name}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={r.is_connected ? "connected" : "disconnected"} />
                      <button
                        type="button"
                        disabled={disconnectingId === r.id}
                        onClick={() => disconnectRepo(r)}
                        className="inline-flex items-center gap-1 border border-[#B84A3A] bg-[#FAF8F4] px-2.5 py-1 font-mono text-[11px] uppercase text-[#B84A3A] hover:bg-[#B84A3A] hover:text-white disabled:opacity-50"
                      >
                        {disconnectingId === r.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Unlink className="h-3 w-3" />
                        )}
                        Disconnect
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
                Remote GitHub Repositories ({filteredRemoteRepos.length})
              </h3>
              {selectedRemoteNames.length > 0 && (
                <button
                  type="button"
                  disabled={bulkConnecting || !selectedProjectId}
                  onClick={attachSelectedRepositories}
                  className="inline-flex items-center gap-1.5 border border-[#242724] bg-[#E66B36] px-3 py-1 font-mono text-[11px] font-semibold uppercase text-white hover:bg-[#242724] disabled:opacity-50"
                >
                  {bulkConnecting ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Plus className="h-3 w-3" />
                  )}
                  Connect Selected ({selectedRemoteNames.length})
                </button>
              )}
            </div>

            {repos.length > 0 && (
              <div className="relative mb-3">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#5B5E58]" />
                <input
                  placeholder="Filter remote repositories..."
                  value={remoteSearch}
                  onChange={(e) => setRemoteSearch(e.target.value)}
                  className="w-full border border-[#D3D0C7] bg-[#F1EEE7] pl-8 pr-3 py-1.5 font-mono text-xs text-[#242724]"
                />
              </div>
            )}

            {repos.length === 0 ? (
              <p className="font-mono text-xs text-[#5B5E58]">
                Configure GITHUB_DEFAULT_TOKEN in backend environment or test a GitHub PAT above to enumerate GitHub
                repositories.
              </p>
            ) : filteredRemoteRepos.length === 0 ? (
              <p className="font-mono text-xs text-[#5B5E58]">No remote repositories match "{remoteSearch}".</p>
            ) : (
              <div className="max-h-96 overflow-y-auto divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
                {filteredRemoteRepos.map((r) => {
                  const isAttached = attachedToSelectedSet.has(String(r.full_name).toLowerCase());
                  const isChecked = selectedRemoteNames.includes(r.full_name);
                  const isConnecting = connectingKey === r.full_name;
                  return (
                    <div
                      key={r.id || r.full_name}
                      className={`flex items-center justify-between gap-3 p-3 text-xs transition-colors ${
                        isChecked ? "bg-[#FAF8F4]" : "hover:bg-[#FAF8F4]/70"
                      }`}
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          disabled={isAttached || !selectedProjectId}
                          checked={isChecked}
                          onChange={() => toggleSelectRemote(r.full_name)}
                          aria-label={`Select ${r.full_name}`}
                          className="mt-0.5 h-3.5 w-3.5 accent-[#E66B36]"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-mono font-semibold text-[#242724]">{r.full_name}</div>
                          <div className="font-mono text-[11px] text-[#5B5E58]">
                            {r.language} // {r.default_branch}
                          </div>
                        </div>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={r.private ? "private" : "public"} />
                        {isAttached ? (
                          <span className="inline-flex items-center gap-1 border border-[#617568]/60 bg-[#617568]/15 px-2.5 py-1 font-mono text-[11px] uppercase text-[#334339]">
                            <Check className="h-3 w-3" /> Attached
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isConnecting || bulkConnecting || !selectedProjectId}
                            onClick={() => attachSingleRepository(r)}
                            className="inline-flex items-center gap-1 border border-[#242724] bg-[#242724] px-2.5 py-1 font-mono text-[11px] uppercase text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36] disabled:opacity-50"
                          >
                            {isConnecting ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Plus className="h-3 w-3" />
                            )}
                            {isConnecting ? "Connecting..." : "Connect Repository"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
