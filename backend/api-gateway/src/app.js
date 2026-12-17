import crypto from "crypto";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import axios from "axios";
import jwt from "jsonwebtoken";
import swaggerUi from "swagger-ui-express";
import { createProxyMiddleware } from "http-proxy-middleware";

import { config } from "./config.js";
import { openApiSpec } from "./openapi.js";

export function createGatewayApp(customConfig = config) {
  const app = express();
  app.set("trust proxy", 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: customConfig.corsOrigins,
      credentials: true,
    })
  );

  app.use((req, res, next) => {
    const reqId = req.headers["x-request-id"] || crypto.randomUUID();
    req.headers["x-request-id"] = reqId;
    res.setHeader("X-Request-ID", reqId);
    next();
  });

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use("/api", limiter);

  // OpenAPI & Swagger Documentation
  app.get("/api/openapi.json", (_req, res) => res.json(openApiSpec));
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Gateway Aggregated Health Check
  app.get("/api/health", async (_req, res) => {
    const probe = async (url) => {
      try {
        const resp = await axios.get(url, { timeout: 5000 });
        return { status: "healthy", httpStatus: resp.status, data: resp.data };
      } catch (err) {
        return { status: "unreachable", error: err.message };
      }
    };

    const [pythonHealth, javaHealth] = await Promise.all([
      probe(`${customConfig.pythonAiUrl}/health`),
      probe(`${customConfig.javaCoreUrl}/api/java/health`),
    ]);

    res.json({
      service: "enviroforge-api-gateway",
      status: pythonHealth.status === "healthy" ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      services: {
        pythonAiService: pythonHealth,
        javaCoreService: javaHealth,
      },
    });
  });

  // Gateway-level JWT validation helper for /api/gateway/whoami diagnostic
  app.get("/api/gateway/whoami", (req, res) => {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) {
      return res.status(401).json({ error: "unauthorized", message: "Missing Bearer token" });
    }
    try {
      const payload = jwt.verify(auth.slice(7), customConfig.jwtSecret);
      return res.json({ gateway_verified: true, user: payload });
    } catch (err) {
      return res.status(401).json({ error: "invalid_token", message: err.message });
    }
  });

  // Route Java Core endpoints (/api/java/*) to Spring Boot
  app.use(
    "/api/java",
    createProxyMiddleware({
      target: customConfig.javaCoreUrl,
      changeOrigin: true,
      proxyTimeout: 60000,
      timeout: 60000,
      pathRewrite: (path) => `/api/java${path}`,
      on: {
        error: (_err, _req, res) => {
          if (!res.headersSent) {
            res.status(503).json({
              error: "java_service_unavailable",
              message: "Java Spring Boot Core Service is not reachable at " + customConfig.javaCoreUrl,
            });
          }
        },
      },
    })
  );

  // Route all other /api/* requests to Python FastAPI AI & Database Core
  app.use(
    "/api",
    createProxyMiddleware({
      target: customConfig.pythonAiUrl,
      changeOrigin: true,
      proxyTimeout: 60000,
      timeout: 60000,
      pathRewrite: (path) => `/api${path}`,
      on: {
        error: (_err, _req, res) => {
          if (!res.headersSent) {
            res.status(503).json({
              error: "python_service_unavailable",
              message: "Python FastAPI Service is not reachable at " + customConfig.pythonAiUrl,
            });
          }
        },
      },
    })
  );

  return app;
}
