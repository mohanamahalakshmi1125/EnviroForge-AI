export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "EnviroForge AI API Gateway",
    version: "1.0.0",
    description:
      "Unified Enterprise API Gateway routing authentication, database abstraction, AI code analysis, test execution, environment orchestration, and release management across Python FastAPI and Java Spring Boot services.",
  },
  servers: [{ url: "http://localhost:4000", description: "Local API Gateway" }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  paths: {
    "/api/health": {
      get: {
        summary: "Aggregated microservice and database health",
        responses: { 200: { description: "Gateway and downstream service health status" } },
      },
    },
    "/api/auth/register": { post: { summary: "Register user account" } },
    "/api/auth/login": { post: { summary: "Authenticate and issue JWT + Refresh token" } },
    "/api/auth/profile": { get: { summary: "Get authenticated user profile", security: [{ bearerAuth: [] }] } },
    "/api/database/status": { get: { summary: "Primary & secondary database adapter status" } },
    "/api/database/test-connection": { post: { summary: "Validate relational DB connection string" } },
    "/api/projects": {
      get: { summary: "List projects", security: [{ bearerAuth: [] }] },
      post: { summary: "Create project", security: [{ bearerAuth: [] }] },
    },
    "/api/ai/analyze": { post: { summary: "Run deterministic + AI code change analysis", security: [{ bearerAuth: [] }] } },
    "/api/ai/test-selection": { post: { summary: "Intelligent weighted test recommendation", security: [{ bearerAuth: [] }] } },
    "/api/environments": {
      get: { summary: "List isolated test environments", security: [{ bearerAuth: [] }] },
      post: { summary: "Provision isolated test environment", security: [{ bearerAuth: [] }] },
    },
    "/api/tests/execute": { post: { summary: "Execute real pytest test suite", security: [{ bearerAuth: [] }] } },
    "/api/releases": {
      get: { summary: "List releases", security: [{ bearerAuth: [] }] },
      post: { summary: "Create release candidate", security: [{ bearerAuth: [] }] },
    },
    "/api/releases/{id}/approve": { post: { summary: "Approve release (RBAC gated)", security: [{ bearerAuth: [] }] } },
    "/api/releases/{id}/deploy": { post: { summary: "Deploy approved release", security: [{ bearerAuth: [] }] } },
    "/api/releases/{id}/rollback": { post: { summary: "Rollback release with health verification", security: [{ bearerAuth: [] }] } },
  },
};
