import React, { createContext, useCallback, useContext, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Info,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";

interface ToastItem {
  id: number;
  tone: "info" | "success" | "error";
  message: string;
}

interface ToastContextValue {
  notify: (message: string, tone?: "info" | "success" | "error") => void;
}

const ToastContext = createContext<ToastContextValue>({ notify: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: "info" | "success" | "error" = "info") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start justify-between gap-3 border px-3.5 py-2.5 text-xs shadow-sm ${
              t.tone === "error"
                ? "border-[#B84A3A] bg-[#FAF8F4] text-[#B84A3A]"
                : t.tone === "success"
                ? "border-[#617568] bg-[#FAF8F4] text-[#242724]"
                : "border-[#242724] bg-[#FAF8F4] text-[#242724]"
            }`}
          >
            <span className="font-mono">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              aria-label="Dismiss notification"
              className="text-[#5B5E58] hover:text-[#242724]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  return useContext(ToastContext);
}

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = "",
}) => (
  <div className={`border border-[#D3D0C7] bg-[#FAF8F4] p-5 ${className}`}>{children}</div>
);

export const SurfacePanel: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = "",
}) => (
  <div className={`border border-[#D3D0C7] bg-[#E7E5DD] p-4 ${className}`}>{children}</div>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  section?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, section, actions }) => (
  <div className="mb-6 border-b border-[#D3D0C7] pb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {section && (
        <div className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#E66B36]">
          {section}
        </div>
      )}
      <h1 className="font-display text-2xl font-bold tracking-tight text-[#242724] sm:text-[28px]">
        {title}
      </h1>
      {subtitle && <p className="mt-1 text-sm text-[#5B5E58]">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = (status || "unknown").toLowerCase();
  let cls = "border-[#D3D0C7] bg-[#E7E5DD] text-[#242724]";
  let dot = "bg-[#5B5E58]";

  if (
    ["passed", "connected", "healthy", "approved", "deployed", "verified", "running", "active", "completed", "real_docker"].includes(
      s
    )
  ) {
    cls = "border-[#617568]/50 bg-[#617568]/12 text-[#334339]";
    dot = "bg-[#617568]";
  } else if (["failed", "error", "rejected", "unreachable", "critical"].includes(s)) {
    cls = "border-[#B84A3A]/50 bg-[#B84A3A]/10 text-[#963628]";
    dot = "bg-[#B84A3A]";
  } else if (["pending", "awaiting_approval", "warning", "degraded", "high", "demo", "flaky"].includes(s)) {
    cls = "border-[#D5A34B]/60 bg-[#D5A34B]/15 text-[#7A591C]";
    dot = "bg-[#D5A34B]";
  } else if (["deterministic_weighted", "hybrid_historical_weighted", "production"].includes(s)) {
    cls = "border-[#E66B36]/50 bg-[#E66B36]/10 text-[#B34618]";
    dot = "bg-[#E66B36]";
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wider ${cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
};

export const LoadingBlock: React.FC<{ label?: string }> = ({ label = "LOADING TELEMETRY..." }) => (
  <div className="border border-[#D3D0C7] bg-[#FAF8F4] p-6">
    <div className="flex items-center gap-3 text-[#242724]">
      <Loader2 className="h-4 w-4 animate-spin text-[#E66B36]" />
      <span className="font-mono text-xs uppercase tracking-wider">{label}</span>
    </div>
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      <div className="h-10 animate-pulse bg-[#E7E5DD]" />
      <div className="h-10 animate-pulse bg-[#E7E5DD]" />
      <div className="h-10 animate-pulse bg-[#E7E5DD]" />
    </div>
  </div>
);

export const ErrorAlert: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="mb-4 flex items-start justify-between gap-3 border border-[#B84A3A] bg-[#B84A3A]/10 p-3.5 text-xs text-[#7E291C]"
  >
    <div className="flex items-start gap-2.5">
      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B84A3A]" />
      <span className="font-mono leading-relaxed">{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 border border-[#B84A3A] px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-[#B84A3A] hover:bg-[#B84A3A] hover:text-white"
      >
        Retry
      </button>
    )}
  </div>
);

export const SuccessAlert: React.FC<{ message: string }> = ({ message }) => (
  <div className="mb-4 flex items-center gap-2.5 border border-[#617568] bg-[#617568]/12 p-3.5 text-xs text-[#242724]">
    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#617568]" />
    <span className="font-mono">{message}</span>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center border border-dashed border-[#BDB9AE] bg-[#E7E5DD]/45 p-8 text-center">
    <Info className="mb-2.5 h-6 w-6 text-[#5B5E58]" />
    <h3 className="font-display text-sm font-semibold uppercase tracking-wide text-[#242724]">
      {title}
    </h3>
    <p className="mt-1 max-w-md text-xs text-[#5B5E58]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ExpandableLogPanel: React.FC<{
  title: string;
  content: string;
  defaultOpen?: boolean;
}> = ({ title, content, defaultOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen);
  const { notify } = useToast();

  const copyLogs = () => {
    navigator.clipboard?.writeText(content);
    notify("Logs copied to clipboard", "success");
  };

  return (
    <div className="border border-[#D3D0C7] bg-[#FAF8F4]">
      <div className="flex items-center justify-between border-b border-[#D3D0C7] bg-[#E7E5DD] px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-wider text-[#242724]"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>{title}</span>
        </button>
        <button
          type="button"
          onClick={copyLogs}
          className="inline-flex items-center gap-1 border border-[#D3D0C7] bg-[#FAF8F4] px-2 py-0.5 font-mono text-[11px] text-[#242724] hover:border-[#242724]"
        >
          <Copy className="h-3 w-3" /> Copy
        </button>
      </div>
      {open && (
        <pre className="max-h-72 overflow-auto bg-[#242724] p-3.5 font-mono text-xs leading-relaxed text-[#F1EEE7] whitespace-pre-wrap">
          {content || "No output recorded."}
        </pre>
      )}
    </div>
  );
};

export const DatabaseUnconfiguredBanner: React.FC<{ status?: string; missing?: string[] }> = ({
  status,
  missing,
}) => {
  if (status === "connected") return null;
  return (
    <div className="mb-5 flex flex-col gap-3 border border-[#D5A34B] bg-[#D5A34B]/15 p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#966C1F]" />
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wide text-[#242724]">
            Database Status: {status || "unconfigured"}
          </p>
          <p className="mt-0.5 text-xs text-[#434640]">
            Configure <code className="border border-[#D3D0C7] bg-[#FAF8F4] px-1 font-mono">DATABASE_URL</code> in
            backend <code className="border border-[#D3D0C7] bg-[#FAF8F4] px-1 font-mono">.env</code> and apply Alembic
            migrations.
            {missing && missing.length > 0 ? ` Missing: ${missing.join(", ")}` : ""}
          </p>
        </div>
      </div>
      <Link
        to="/database"
        className="inline-flex shrink-0 items-center gap-1.5 border border-[#242724] bg-[#242724] px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-[#F1EEE7] hover:bg-[#E66B36] hover:border-[#E66B36]"
      >
        <Database className="h-3.5 w-3.5" />
        Configure DB
      </Link>
    </div>
  );
};
