import express from "express";
import helmet from "helmet";
import "./env.js";
import { getDb } from "./db.js";
import authRoutes from "./routes/auth.js";
import complaintsRoutes from "./routes/complaints.js";
import aiRoutes from "./routes/ai.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "4mb" }));

app.get("/api/health", async (_req, res) => {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return res.json({ ok: true, database: "mongodb" });
  } catch (err) {
    console.error("Health check failed:", err.message);
    return res.status(500).json({ ok: false, error: "Database connection failed." });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/complaints", complaintsRoutes);
app.use("/api/ai", aiRoutes);

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Request payload is too large." });
  }
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  console.error("Unhandled server error:", err);
  return res.status(500).json({ error: "Internal server error." });
});

export default app;
