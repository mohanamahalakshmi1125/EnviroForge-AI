import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App, { AppRoutes } from "../App";
import { AuthProvider } from "../contexts/AuthContext";
import { ToastProvider } from "../components/ui/Primitives";
import { api } from "../api/client";

vi.mock("../api/client", () => ({
  api: {
    get: vi.fn((url: string) => {
      if (url === "/database/status") {
        return Promise.resolve({
          data: {
            primary: {
              provider: "unconfigured",
              status: "unconfigured",
              connected: false,
              missing_config: ["DATABASE_URL"],
            },
            secondary_adapters: [],
          },
        });
      }
      if (url === "/database/providers") {
        return Promise.resolve({ data: { providers: [] } });
      }
      if (url === "/analytics/dashboard") {
        return Promise.resolve({
          data: {
            kpis: {
              total_projects: 0,
              active_projects: 0,
              running_environments: 0,
              successful_executions: 0,
              failed_executions: 0,
              deployment_success_rate: null,
              pending_approvals: 0,
              ai_recommendations_count: 0,
            },
            execution_trend: [],
            recent_activities: [],
          },
        });
      }
      if (url === "/auth/profile") {
        return Promise.resolve({
          data: {
            user: {
              id: "u-1",
              email: "op@enviroforge.dev",
              username: "operator",
              full_name: "Lead Operator",
              primary_role: "Super Admin",
              is_active: true,
            },
          },
        });
      }
      return Promise.resolve({ data: { items: [], pipelines: [], executions: [], services: [], edges: [] } });
    }),
    post: vi.fn(),
    delete: vi.fn(),
  },
  formatApiError: (e: any) => e?.message || "Error",
}));

describe("EnviroForge AI — Environment Zero UI", () => {
  it("renders Environment Zero landing page with pipeline stages and CTAs", async () => {
    render(<App />);
    expect(await screen.findByText(/ENGINEER SOFTWARE THAT TESTS ITSELF\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/Launch Workspace/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Explore the Platform/i)).toBeInTheDocument();
    expect(screen.getAllByText(/IMPACT ANALYSIS/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/RELEASE VERIFICATION/i).length).toBeGreaterThanOrEqual(1);
  });

  it.each([
    ["/login", /Sign in to EnviroForge AI/i],
    ["/register", /Create EnviroForge Account/i],
    ["/forgot-password", /Reset Password/i],
    ["/database", /Database Connections & Adapters/i],
  ])("renders public/setup route %s", async (route, expected) => {
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[route]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it.each([
    ["/dashboard", /Operations Overview/i],
    ["/projects", /02 \/ WORKSPACE DIRECTORY/i],
    ["/projects/p1", /Project not found/i],
    ["/repositories", /Repository Connections/i],
    ["/code-analysis", /Source Impact Analysis/i],
    ["/ai-recommendations", /AI Test Prioritization/i],
    ["/environments", /Isolated Test Environments/i],
    ["/environments/e1", /Environment not found/i],
    ["/test-execution", /Automated Test Execution/i],
    ["/test-reports", /Test Reports & Execution History/i],
    ["/microservices", /Microservice Integration & Topology/i],
    ["/data-generator", /Synthetic Test Data Generator/i],
    ["/flaky-tests", /Flaky Test Detection & Stability/i],
    ["/pipelines", /Pipeline Orchestration/i],
    ["/releases", /Release Approval & Policy Gates/i],
    ["/deployments", /Deployment Timeline & Verification/i],
    ["/rollbacks", /Controlled Artifact Rollback/i],
    ["/notifications", /Notifications & System Alerts/i],
    ["/analytics", /Engineering Quality & Velocity/i],
    ["/users", /User Management & RBAC/i],
    ["/settings", /Operator Profile & Security Policy/i],
    ["/system-health", /System Health & Security Audit Trail/i],
  ])("renders authenticated route %s", async (route, expected) => {
    localStorage.setItem("ef_access_token", "test-jwt-token");
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[route]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );
    expect(await screen.findByText(expected)).toBeInTheDocument();
    localStorage.removeItem("ef_access_token");
  });

  it("supports interactive repository selection, attach, and disconnect on /repositories", async () => {
    localStorage.setItem("ef_access_token", "test-jwt-token");
    let attachedRepos: any[] = [];
    const mockedGet = vi.mocked(api.get);
    const mockedPost = vi.mocked(api.post);
    const mockedDelete = vi.mocked(api.delete);

    const baseImpl = mockedGet.getMockImplementation()!;
    mockedGet.mockImplementation((url: string) => {
      if (url === "/projects") {
        return Promise.resolve({
          data: { items: [{ id: "p-1", name: "Checkout Core", slug: "checkout-core", status: "active" }] },
        }) as any;
      }
      if (url === "/github/status") {
        return Promise.resolve({ data: { configured: true, auth_mode: "token" } }) as any;
      }
      if (url === "/github/repositories") {
        return Promise.resolve({
          data: {
            github: {
              connected: true,
              repositories: [
                {
                  id: 101,
                  full_name: "acme/enviroforge-demo",
                  default_branch: "main",
                  language: "Python",
                  private: false,
                  clone_url: "https://github.com/acme/enviroforge-demo.git",
                },
              ],
            },
            connected_project_repositories: attachedRepos,
          },
        }) as any;
      }
      return baseImpl(url) as any;
    });

    mockedPost.mockImplementation((url: string, body: any) => {
      if (url === "/projects/p-1/repositories") {
        attachedRepos = [
          {
            id: "repo-1",
            project_id: "p-1",
            project_name: "Checkout Core",
            provider: body.provider,
            full_name: body.full_name,
            default_branch: body.default_branch,
            is_connected: true,
          },
        ];
        return Promise.resolve({ data: { repository: attachedRepos[0] } }) as any;
      }
      return Promise.resolve({ data: {} }) as any;
    });

    mockedDelete.mockImplementation((url: string) => {
      if (url === "/projects/p-1/repositories/repo-1") {
        attachedRepos = [];
        return Promise.resolve({ data: { message: "Disconnected 'acme/enviroforge-demo'" } }) as any;
      }
      return Promise.resolve({ data: {} }) as any;
    });

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={["/repositories"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    const connectBtn = await screen.findByRole("button", { name: /Connect Repository/i });
    fireEvent.click(connectBtn);

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledWith(
        "/projects/p-1/repositories",
        expect.objectContaining({
          provider: "github",
          full_name: "acme/enviroforge-demo",
          default_branch: "main",
        })
      );
    });

    const disconnectBtn = await screen.findByRole("button", { name: /Disconnect/i });
    fireEvent.click(disconnectBtn);

    await waitFor(() => {
      expect(mockedDelete).toHaveBeenCalledWith("/projects/p-1/repositories/repo-1");
    });

    mockedGet.mockImplementation(baseImpl);
    localStorage.removeItem("ef_access_token");
  });
});
