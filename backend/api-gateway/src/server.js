import { config } from "./config.js";
import { createGatewayApp } from "./app.js";

if (process.env.NODE_ENV === "production") {
  const secret = config.jwtSecret || "";
  if (secret.length < 32 || secret.includes("dev-insecure") || secret.includes("change-me")) {
    throw new Error("Unsafe JWT_SECRET configured for NODE_ENV=production. Set a >=32-char random secret.");
  }
}

const app = createGatewayApp(config);

app.listen(config.port, () => {
  console.log(`[enviroforge-api-gateway] Listening on http://localhost:${config.port}`);
  console.log(`[enviroforge-api-gateway] Swagger UI at http://localhost:${config.port}/api/docs`);
});
