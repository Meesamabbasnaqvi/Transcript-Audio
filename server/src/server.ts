import "dotenv/config";
import cors from "cors";
import express from "express";
import { createApiRouter } from "./routes/api.js";

function normalizeOrigin(raw: string): string {
  const trimmed = raw.trim();
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/+$/, "");
  }
}

export function createApp() {
  const app = express();
  const configuredOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);

  app.use(
    cors({
      origin: [...configuredOrigins, "http://127.0.0.1:5173"],
    })
  );
  app.use(express.json({ limit: "10mb" }));

  app.use("/api", createApiRouter());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("server.ts") || process.argv[1].endsWith("server.js"));

if (isDirectRun) {
  const port = Number(process.env.PORT || 5000);
  const app = createApp();
  app.listen(port, () => {
    console.log(`Transcript Studio API running on http://localhost:${port}`);
  });
}
