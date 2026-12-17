import React, { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  Bell,
  Boxes,
  CheckSquare,
  Cpu,
  Database,
  FileText,
  FolderGit2,
  GitBranch,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  Play,
  Rocket,
  RotateCcw,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { DatabaseUnconfiguredBanner, StatusBadge } from "../components/ui/Primitives";

const NUMBERED_NAV = [
  { num: "01", to: "/dashboard", label: "Overview", icon: LayoutGrid },
  { num: "02", to: "/projects", label: "Projects", icon: FolderGit2 },
  { num: "03", to: "/repositories", label: "Repository Connections", icon: GitBranch },
  {
    num: "04",
    to: "/code-analysis",
    label: "Code Intelligence",
    icon: Cpu,
    sub: { to: "/ai-recommendations", label: "AI Test Selection", icon: Sparkles },
  },
  {
    num: "05",
    to: "/test-execution",
    label: "Test Operations",
    icon: Play,
    sub: { to: "/test-reports", label: "JUnit Reports", icon: FileText },
  },
  {
    num: "06",
    to: "/environments",
    label: "Environment Lab",
    icon: Server,
    sub: { to: "/microservices", label: "Service Mesh", icon: Workflow },
  },
  { num: "07", to: "/data-generator", label: "Synthetic Data", icon: Boxes },
  {
    num: "08",
    to: "/flaky-tests",
    label: "Quality Intelligence",
    icon: Activity,
    sub: { to: "/analytics", label: "Productivity Metrics", icon: CheckSquare },
  },
  {
    num: "09",
    to: "/releases",
    label: "Release Control",
    icon: Rocket,
    sub: { to: "/pipelines", label: "CI/CD Pipelines", icon: CheckSquare },
  },
  { num: "10", to: "/deployments", label: "Deployment Center", icon: History },
  { num: "11", to: "/rollbacks", label: "Rollback Operations", icon: RotateCcw },
  {
    num: "12",
    to: "/system-health",
    label: "System Monitoring",
    icon: ShieldCheck,
    sub: { to: "/database", label: "Database Adapters", icon: Database },
  },
  { num: "13", to: "/notifications", label: "Audit Records", icon: Bell },
  {
    num: "14",
    to: "/users",
    label: "Administration",
    icon: Users,
    sub: { to: "/settings", label: "Workspace Settings", icon: Settings },
  },
];

export const DashboardLayout: React.FC = () => {
  const { user, dbStatus, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    api
      .get("/notifications")
      .then((res) => setUnreadCount(res.data.unread_count || 0))
      .catch(() => {});
  }, [user]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen bg-[#F1EEE7] text-[#242724]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#242724]/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Industrial Navigation Rail */}
      <aside
        aria-label="Primary Engineering Navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-[#D3D0C7] bg-[#E7E5DD] transition-transform duration-200 lg:static lg:w-64 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#D3D0C7] px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center border border-[#242724] bg-[#242724] font-mono text-xs font-semibold text-[#F1EEE7]">
              EF
            </div>
            <div>
              <div className="font-display text-sm font-bold tracking-tight text-[#242724]">
                ENVIROFORGE
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B5E58]">
                LAB / WORKSTATION
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="p-1 text-[#5B5E58] hover:text-[#242724] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {NUMBERED_NAV.map((item) => {
            const Icon = item.icon;
            const SubIcon = item.sub?.icon;
            return (
              <div key={item.num}>
                <NavLink
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `group flex items-center gap-2 border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-[#242724] bg-[#FAF8F4] text-[#242724]"
                        : "border-transparent text-[#454842] hover:border-[#D3D0C7] hover:bg-[#FAF8F4]/60 hover:text-[#242724]"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`font-mono text-[10px] ${
                          isActive ? "text-[#E66B36] font-semibold" : "text-[#5B5E58]"
                        }`}
                      >
                        {item.num}
                      </span>
                      <Icon className="h-3.5 w-3.5 shrink-0 stroke-[1.75]" />
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
                {item.sub && SubIcon && (
                  <NavLink
                    to={item.sub.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `ml-6 mt-0.5 flex items-center gap-2 border-l pl-2.5 py-1 text-[11px] transition-colors ${
                        isActive
                          ? "border-[#E66B36] font-semibold text-[#242724]"
                          : "border-[#D3D0C7] text-[#5B5E58] hover:border-[#242724] hover:text-[#242724]"
                      }`
                    }
                  >
                    <SubIcon className="h-3 w-3 shrink-0 stroke-[1.75]" />
                    <span className="truncate">{item.sub.label}</span>
                  </NavLink>
                )}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-[#D3D0C7] bg-[#FAF8F4] p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-mono uppercase text-[#5B5E58]">DB Engine</span>
            <StatusBadge status={dbStatus?.primary?.status || "checking"} />
          </div>
          {user && (
            <div className="mt-2.5 flex items-center justify-between border-t border-[#D3D0C7] pt-2.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#242724]">{user.full_name}</div>
                <div className="truncate font-mono text-[10px] uppercase tracking-wider text-[#E66B36]">
                  {user.primary_role}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="border border-transparent p-1.5 text-[#5B5E58] hover:border-[#D3D0C7] hover:text-[#B84A3A]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Engineering Control Surface */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#D3D0C7] bg-[#F1EEE7]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="border border-[#D3D0C7] bg-[#FAF8F4] p-1.5 text-[#242724] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-3 font-mono text-[11px] uppercase tracking-wider text-[#5B5E58] sm:flex">
              <span className="inline-flex items-center gap-1.5 text-[#242724]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#617568]" />
                CONTROL ROOM / ENV-0
              </span>
              <span className="text-[#D3D0C7]">|</span>
              <span>FASTAPI + GATEWAY + SPRING BOOT</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/database"
              className="flex items-center gap-2 border border-[#D3D0C7] bg-[#FAF8F4] px-2.5 py-1 font-mono text-[11px] hover:border-[#242724]"
            >
              <Database className="h-3.5 w-3.5 text-[#E66B36]" />
              <span className="hidden text-[#242724] sm:inline uppercase">
                {dbStatus?.primary?.provider || "unconfigured"}
              </span>
              <StatusBadge status={dbStatus?.primary?.status || "unknown"} />
            </Link>
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative border border-[#D3D0C7] bg-[#FAF8F4] p-1.5 text-[#242724] hover:border-[#242724]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center bg-[#E66B36] px-1 font-mono text-[10px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 blueprint-subgrid p-4 sm:p-6">
          <DatabaseUnconfiguredBanner
            status={dbStatus?.primary?.status}
            missing={dbStatus?.primary?.missing_config}
          />
          <div className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
