import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Cpu,
  Database,
  GitBranch,
  Layers,
  Play,
  Rocket,
  Server,
} from "lucide-react";
import { api, formatApiError } from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { Card, ErrorAlert, StatusBadge, SuccessAlert } from "../components/ui/Primitives";

const PIPELINE_STAGES = [
  {
    code: "01",
    label: "SOURCE CODE",
    icon: GitBranch,
    subsystem: "GITHUB / LOCAL WORKSPACE",
    detail: "Ingests repository diffs, branches, pull requests, or verified ZIP archives without exposing tokens.",
  },
  {
    code: "02",
    label: "IMPACT ANALYSIS",
    icon: Cpu,
    subsystem: "AST + DEPENDENCY GRAPH",
    detail: "Deterministically parses Python AST, JS/TS imports, and Java annotations to map impacted modules.",
  },
  {
    code: "03",
    label: "INTELLIGENT TEST SELECTION",
    icon: Layers,
    subsystem: "WEIGHTED RISK ENGINE",
    detail: "Prioritizes test suites using direct module overlap, API route impact, and historical failure weights.",
  },
  {
    code: "04",
    label: "ENVIRONMENT PROVISIONING",
    icon: Server,
    subsystem: "DOCKER / K8S / DEMO",
    detail: "Allocates isolated execution sandboxes with strict CPU/memory quotas and automated expiration.",
  },
  {
    code: "05",
    label: "TEST EXECUTION",
    icon: Play,
    subsystem: "PYTEST + JUNIT PARSER",
    detail: "Runs real tests inside isolated sandbox copies, collects JUnit XML, and diagnoses tracebacks.",
  },
  {
    code: "06",
    label: "RELEASE VERIFICATION",
    icon: Rocket,
    subsystem: "RBAC APPROVAL + ROLLBACK",
    detail: "Enforces release policies, verifies deployment health, and executes audited artifact rollbacks.",
  },
];

export const LandingPage: React.FC = () => {
  const { user, dbStatus } = useAuth();
  const [activeStage, setActiveStage] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStage((prev) => (prev + 1) % PIPELINE_STAGES.length);
    }, 2400);
    return () => clearInterval(timer);
  }, []);

  const currentStage = PIPELINE_STAGES[activeStage];

  return (
    <div className="min-h-screen bg-[#F1EEE7] text-[#242724]">
      {/* Industrial Top Bar */}
      <header className="border-b border-[#D3D0C7] bg-[#F1EEE7]/95 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center border border-[#242724] bg-[#242724] font-mono text-xs font-semibold text-[#F1EEE7]">
              EF
            </div>
            <div>
              <span className="font-display text-base font-bold tracking-tight text-[#242724]">
                ENVIROFORGE AI
              </span>
              <span className="ml-2.5 hidden border-l border-[#D3D0C7] pl-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#5B5E58] sm:inline">
                AUTONOMOUS QA & ORCHESTRATION
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/database"
              className="hidden items-center gap-2 border border-[#D3D0C7] bg-[#FAF8F4] px-2.5 py-1 font-mono text-[11px] hover:border-[#242724] sm:inline-flex"
            >
              <Database className="h-3.5 w-3.5 text-[#E66B36]" />
              <span>DB</span>
              <StatusBadge status={dbStatus?.primary?.status || "checking"} />
            </Link>
            {user ? (
              <Link
                to="/dashboard"
                className="border border-[#242724] bg-[#242724] px-4 py-1.5 font-mono text-xs font-medium uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]"
              >
                Launch Workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="border border-[#D3D0C7] bg-[#FAF8F4] px-3.5 py-1.5 font-mono text-xs uppercase tracking-wider text-[#242724] hover:border-[#242724]"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="border border-[#242724] bg-[#242724] px-4 py-1.5 font-mono text-xs font-medium uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]"
                >
                  Launch Workspace
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="blueprint-grid border-b border-[#D3D0C7]">
        <div className="mx-auto max-w-7xl px-6 py-14 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <div className="mb-4 inline-flex items-center gap-2 border border-[#D3D0C7] bg-[#FAF8F4] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-[#242724]">
                <span className="h-2 w-2 bg-[#E66B36]" />
                SYSTEM SPEC / ENV-ZERO / VERIFICATION WORKSTATION
              </div>
              <h1 className="font-display text-4xl font-bold leading-[1.02] tracking-tight text-[#242724] sm:text-6xl">
                ENGINEER SOFTWARE THAT TESTS ITSELF.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#4B4E48] sm:text-lg">
                Autonomous software testing and environment orchestration built for engineering rigor.
                Map AST code impact, select high-risk test suites, isolate execution environments, and gate
                production releases with verified rollbacks.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={user ? "/dashboard" : "/register"}
                  className="inline-flex items-center gap-2.5 border border-[#242724] bg-[#E66B36] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724]"
                >
                  Launch Workspace <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#pipeline-architecture"
                  className="inline-flex items-center gap-2 border border-[#242724] bg-[#FAF8F4] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#242724] hover:bg-[#E7E5DD]"
                >
                  Explore the Platform
                </a>
              </div>
            </div>

            {/* Asymmetric Specification Ledger */}
            <div className="lg:col-span-4">
              <div className="border border-[#242724] bg-[#FAF8F4]">
                <div className="flex items-center justify-between border-b border-[#D3D0C7] bg-[#E7E5DD] px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-[#242724]">
                  <span>LIVE TELEMETRY SPEC</span>
                  <span className="text-[#E66B36]">REV 1.0</span>
                </div>
                <dl className="divide-y divide-[#D3D0C7] text-xs">
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <dt className="font-mono uppercase text-[#5B5E58]">Database Layer</dt>
                    <dd><StatusBadge status={dbStatus?.primary?.status || "checking"} /></dd>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <dt className="font-mono uppercase text-[#5B5E58]">Provider</dt>
                    <dd className="font-mono font-medium uppercase text-[#242724]">
                      {dbStatus?.primary?.provider || "unconfigured"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <dt className="font-mono uppercase text-[#5B5E58]">Gateway Stack</dt>
                    <dd className="font-mono text-[#242724]">NODE + FASTAPI + SPRING</dd>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2.5">
                    <dt className="font-mono uppercase text-[#5B5E58]">RBAC Enforcement</dt>
                    <dd className="font-mono text-[#617568]">6 ROLES ACTIVE</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Animated Horizontal Engineering Pipeline */}
      <section id="pipeline-architecture" className="border-b border-[#D3D0C7] bg-[#E7E5DD]/65 py-14">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E66B36]">
                01 / EXECUTION PIPELINE TOPOLOGY
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#242724]">
                Six-Stage Autonomous Verification Sequence
              </h2>
            </div>
            <div className="font-mono text-xs text-[#5B5E58]">
              STAGE {currentStage.code} ACTIVE — <span className="text-[#242724] font-semibold">{currentStage.label}</span>
            </div>
          </div>

          {/* Horizontal Animated Pipeline */}
          <div className="grid gap-3 md:grid-cols-6">
            {PIPELINE_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const isCurrent = idx === activeStage;
              const isPast = idx < activeStage;
              return (
                <button
                  key={stage.code}
                  type="button"
                  onClick={() => setActiveStage(idx)}
                  className={`relative flex flex-col justify-between border p-4 text-left transition-all ${
                    isCurrent
                      ? "border-[#242724] bg-[#FAF8F4] ring-1 ring-[#E66B36]"
                      : isPast
                      ? "border-[#617568]/60 bg-[#FAF8F4]/80"
                      : "border-[#D3D0C7] bg-[#FAF8F4]/50 hover:border-[#242724]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-mono text-xs font-semibold ${
                          isCurrent ? "text-[#E66B36]" : isPast ? "text-[#617568]" : "text-[#5B5E58]"
                        }`}
                      >
                        {stage.code}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isCurrent
                            ? "bg-[#E66B36] animate-pulse"
                            : isPast
                            ? "bg-[#617568]"
                            : "bg-[#D3D0C7]"
                        }`}
                      />
                    </div>
                    <Icon
                      className={`mt-3 h-5 w-5 stroke-[1.75] ${
                        isCurrent ? "text-[#242724]" : "text-[#5B5E58]"
                      }`}
                    />
                    <div className="mt-3 font-display text-xs font-bold tracking-wide text-[#242724]">
                      {stage.label}
                    </div>
                  </div>
                  <div className="mt-3 border-t border-[#D3D0C7] pt-2 font-mono text-[10px] uppercase text-[#5B5E58]">
                    {stage.subsystem}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Animated SVG Connector Bar + Active Stage Readout */}
          <div className="mt-4 border border-[#D3D0C7] bg-[#FAF8F4] p-5">
            <svg className="mb-3 h-3 w-full" preserveAspectRatio="none" viewBox="0 0 600 12">
              <line x1="0" y1="6" x2="600" y2="6" stroke="#D3D0C7" strokeWidth="1" />
              <line
                x1="0"
                y1="6"
                x2={(activeStage + 1) * 100}
                y2="6"
                stroke="#E66B36"
                strokeWidth="2"
                className="flow-dash"
              />
            </svg>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#E66B36]">
                  STAGE {currentStage.code} // {currentStage.subsystem}
                </div>
                <p className="mt-1 text-sm text-[#242724]">{currentStage.detail}</p>
              </div>
              <Link
                to={user ? "/dashboard" : "/database"}
                className="shrink-0 border border-[#242724] px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider text-[#242724] hover:bg-[#242724] hover:text-[#F1EEE7]"
              >
                Inspect Live System
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Capabilities Index */}
      <section className="mx-auto max-w-7xl px-6 py-14">
        <div className="mb-8 font-mono text-[11px] uppercase tracking-[0.16em] text-[#5B5E58]">
          02 / PLATFORM ARCHITECTURE SPECIFICATIONS
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <div className="font-mono text-xs text-[#E66B36]">SPEC-01 / CODE INTELLIGENCE</div>
            <h3 className="mt-2 font-display text-lg font-bold text-[#242724]">
              Deterministic AST & Risk Scoring
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5B5E58]">
              Parses Python AST, JS/TS imports, and Java Spring routes to pinpoint affected modules and rank
              candidate tests with explicit rationale.
            </p>
          </Card>
          <Card>
            <div className="font-mono text-xs text-[#E66B36]">SPEC-02 / ISOLATED SANDBOXES</div>
            <h3 className="mt-2 font-display text-lg font-bold text-[#242724]">
              Container & Kubernetes Lab
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5B5E58]">
              Provisions isolated Docker containers or clearly labeled DEMO sandboxes with generated Kubernetes Job
              manifests and resource quotas.
            </p>
          </Card>
          <Card>
            <div className="font-mono text-xs text-[#E66B36]">SPEC-03 / RELEASE CONTROL</div>
            <h3 className="mt-2 font-display text-lg font-bold text-[#242724]">
              Policy Gates & Verified Rollback
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5B5E58]">
              Enforces test pass-rate thresholds and RBAC approvals before deployment, with audited artifact
              rollback verification.
            </p>
          </Card>
        </div>
      </section>
    </div>
  );
};

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen blueprint-grid bg-[#F1EEE7] flex items-center justify-center p-4">
      <div className="w-full max-w-md border border-[#242724] bg-[#FAF8F4] p-7">
        <div className="mb-5 border-b border-[#D3D0C7] pb-4">
          <Link to="/" className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E66B36]">
            ← ENVIROFORGE AI
          </Link>
          <h2 className="mt-2 font-display text-2xl font-bold text-[#242724]">
            Sign in to EnviroForge AI
          </h2>
          <p className="mt-1 text-xs text-[#5B5E58]">
            Authenticate to access the engineering workstation
          </p>
        </div>
        {error && <ErrorAlert message={error} />}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724] focus:border-[#242724] focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724] focus:border-[#242724] focus:outline-none"
            />
          </div>
          <button
            disabled={submitting}
            className="w-full border border-[#242724] bg-[#242724] py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36] disabled:opacity-50"
          >
            {submitting ? "AUTHENTICATING..." : "Sign In"}
          </button>
        </form>
        <div className="mt-5 flex justify-between border-t border-[#D3D0C7] pt-4 font-mono text-xs text-[#5B5E58]">
          <Link to="/forgot-password" className="hover:text-[#E66B36]">
            Forgot password?
          </Link>
          <Link to="/register" className="font-semibold text-[#242724] hover:text-[#E66B36]">
            Create account →
          </Link>
        </div>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: "",
    username: "",
    full_name: "",
    password: "",
    role: "Developer",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register(form);
      navigate("/dashboard");
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen blueprint-grid bg-[#F1EEE7] flex items-center justify-center p-4">
      <div className="w-full max-w-md border border-[#242724] bg-[#FAF8F4] p-7">
        <div className="mb-5 border-b border-[#D3D0C7] pb-4">
          <Link to="/" className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E66B36]">
            ← ENVIROFORGE AI
          </Link>
          <h2 className="mt-2 font-display text-2xl font-bold text-[#242724]">
            Create EnviroForge Account
          </h2>
          <p className="mt-1 text-xs text-[#5B5E58]">
            First registered operator receives Super Admin privileges automatically.
          </p>
        </div>
        {error && <ErrorAlert message={error} />}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              Full Name
            </label>
            <input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="mt-1 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              Username
            </label>
            <input
              required
              minLength={3}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="mt-1 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              Email
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              Engineering Role
            </label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="mt-1 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            >
              <option>Developer</option>
              <option>QA Engineer</option>
              <option>Release Manager</option>
              <option>Project Manager</option>
            </select>
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#5B5E58]">
              Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="mt-1 w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
            />
          </div>
          <button
            disabled={submitting}
            className="w-full border border-[#242724] bg-[#E66B36] py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#242724] disabled:opacity-50"
          >
            {submitting ? "PROVISIONING ACCOUNT..." : "Create Account"}
          </button>
        </form>
        <p className="mt-4 border-t border-[#D3D0C7] pt-3 text-center font-mono text-xs text-[#5B5E58]">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-[#242724] hover:text-[#E66B36]">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      const res = await api.post("/auth/forgot-password", { email });
      setMsg(res.data.message);
    } catch (err) {
      setError(formatApiError(err));
    }
  };

  return (
    <div className="min-h-screen blueprint-grid bg-[#F1EEE7] flex items-center justify-center p-4">
      <div className="w-full max-w-md border border-[#242724] bg-[#FAF8F4] p-7">
        <div className="mb-4 border-b border-[#D3D0C7] pb-3">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E66B36]">
            CREDENTIAL RECOVERY
          </div>
          <h2 className="mt-1 font-display text-xl font-bold text-[#242724]">Reset Password</h2>
        </div>
        {error && <ErrorAlert message={error} />}
        {msg && <SuccessAlert message={msg} />}
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            placeholder="operator@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border border-[#D3D0C7] bg-[#F1EEE7] px-3 py-2 text-sm text-[#242724]"
          />
          <button className="w-full border border-[#242724] bg-[#242724] py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]">
            Request Reset
          </button>
        </form>
        <div className="mt-4 text-center font-mono text-xs">
          <Link to="/login" className="text-[#242724] hover:text-[#E66B36]">
            ← Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};
