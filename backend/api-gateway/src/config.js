import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(__dirname, "../../.env");
dotenv.config({ path: rootEnv });

export const config = {
  port: Number(process.env.PORT || process.env.API_GATEWAY_PORT || 4000),
  pythonAiUrl: process.env.PYTHON_AI_SERVICE_URL || "http://127.0.0.1:8000",
  javaCoreUrl: process.env.JAVA_CORE_SERVICE_URL || "http://127.0.0.1:8080",
  jwtSecret: process.env.JWT_SECRET || "dev-insecure-jwt-secret-change-before-production-64chars",
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:5173,http://localhost:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};
