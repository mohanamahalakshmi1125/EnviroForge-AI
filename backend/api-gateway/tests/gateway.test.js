import { describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createGatewayApp } from "../src/app.js";

describe("EnviroForge API Gateway", () => {
  const testConfig = {
    port: 4000,
    pythonAiUrl: "http://127.0.0.1:59991",
    javaCoreUrl: "http://127.0.0.1:59992",
    jwtSecret: "test-secret-key-32-chars-minimum-len",
    corsOrigins: ["http://localhost:5173"],
  };

  const app = createGatewayApp(testConfig);

  it("injects X-Request-ID and returns aggregated health payload", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).toBeTruthy();
    expect(res.body.service).toBe("enviroforge-api-gateway");
    expect(res.body.services).toHaveProperty("pythonAiService");
    expect(res.body.services).toHaveProperty("javaCoreService");
  });

  it("serves OpenAPI JSON specification", async () => {
    const res = await request(app).get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.0.3");
    expect(res.body.paths).toHaveProperty("/api/auth/login");
  });

  it("enforces JWT verification on gateway whoami endpoint", async () => {
    const unauth = await request(app).get("/api/gateway/whoami");
    expect(unauth.status).toBe(401);

    const token = jwt.sign({ sub: "u-1", role: "Super Admin" }, testConfig.jwtSecret, { expiresIn: "5m" });
    const authed = await request(app)
      .get("/api/gateway/whoami")
      .set("Authorization", `Bearer ${token}`);
    expect(authed.status).toBe(200);
    expect(authed.body.gateway_verified).toBe(true);
    expect(authed.body.user.sub).toBe("u-1");
  });
});
