import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FolderGit2, GitBranch, Play, Plus, Search, Upload } from "lucide-react";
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
            <h4 className="mb-2 font-mono text-[11px] uppercase text-[#5B5E58]">Connected Repositories</h4>
            {project.repositories?.length > 0 ? (
              <div className="space-y-1.5">
                {project.repositories.map((r: any) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 font-mono text-xs"
                  >
                    <span className="text-[#242724]">
                      {r.full_name} ({r.provider})
                    </span>
                    <StatusBadge status={r.default_branch} />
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
  const [ghStatus, setGhStatus] = useState<any>(null);
  const [repos, setRepos] = useState<any[]>([]);
  const [projectRepos, setProjectRepos] = useState<any[]>([]);
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, rRes] = await Promise.all([api.get("/github/status"), api.get("/github/repositories")]);
      setGhStatus(sRes.data);
      setRepos(rRes.data.github?.repositories || []);
      setProjectRepos(rRes.data.connected_project_repositories || []);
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
        setMsg(`Connected to GitHub API. Loaded ${res.data.repositories.length} repositories.`);
        setRepos(res.data.repositories);
      } else {
        setError(res.data.message || res.data.error || "GitHub connection failed");
      }
      load();
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div>
      <PageHeader
        section="03 / SOURCE CONNECTIVITY"
        title="Repository Connections"
        subtitle="Authenticate GitHub access or inspect local/sample project repositories"
      />
      {error && <ErrorAlert message={error} />}
      {msg && <SuccessAlert message={msg} />}

      <Card className="mb-6">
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

      {loading ? (
        <LoadingBlock label="INSPECTING REPOSITORY CONNECTIONS..." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
              Workspace Repositories
            </h3>
            {projectRepos.length === 0 ? (
              <p className="font-mono text-xs text-[#5B5E58]">No project repositories attached yet.</p>
            ) : (
              <div className="divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
                {projectRepos.map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-[#242724]">{r.full_name}</div>
                      <div className="font-mono text-[11px] text-[#5B5E58]">
                        {r.provider} // branch: {r.default_branch}
                      </div>
                    </div>
                    <StatusBadge status={r.is_connected ? "connected" : "disconnected"} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724]">
              Remote GitHub Repositories
            </h3>
            {repos.length === 0 ? (
              <p className="font-mono text-xs text-[#5B5E58]">
                Configure GITHUB_DEFAULT_TOKEN in .env to enumerate GitHub repositories.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-[#D3D0C7] border border-[#D3D0C7] bg-[#F1EEE7]">
                {repos.map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-[#242724]">{r.full_name}</div>
                      <div className="font-mono text-[11px] text-[#5B5E58]">
                        {r.language} // {r.default_branch}
                      </div>
                    </div>
                    <StatusBadge status={r.private ? "private" : "public"} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
