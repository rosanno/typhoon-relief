import "dotenv/config";
import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import {
  requireAuth,
  requireAdmin,
  adminUnless,
  errorHandler,
  wrap,
} from "./http.js";
import { attachRealtime, publicCenters } from "./realtime.js";
import { auth } from "./routes/auth.js";
import { users } from "./routes/users.js";
import { centers } from "./routes/centers.js";
import { households, residents } from "./routes/households.js";
import { checkins } from "./routes/checkins.js";
import { distributions } from "./routes/distributions.js";
import { reports } from "./routes/reports.js";

const app = express();
app.set("trust proxy", 1); // so rate limiting sees the real client IP behind a reverse proxy
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// Public: no personal data, only center status and occupancy.
app.get(
  "/api/public/centers",
  wrap(async (_req, res) => {
    res.json(await publicCenters());
  }),
);
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Login is public; /me, /logout and /password guard themselves.
app.use("/api/auth", auth);

// Everything below needs a signed-in staff account.
app.use("/api", requireAuth);

// Admin only: manage accounts, edit centers, delete households, export CSV.
app.use("/api/users", requireAdmin, users);
app.use("/api/centers", adminUnless(["GET"]), centers);
app.use("/api/households", adminUnless(["GET", "POST"]), households);
app.use("/api/reports/export", requireAdmin);

// Any staff member
app.use("/api/residents", residents);
app.use("/api/checkins", checkins);
app.use("/api/distributions", distributions);
app.use("/api/reports", reports);

app.use(errorHandler);

const server = createServer(app);
attachRealtime(server);

const port = Number(process.env.PORT ?? 4000);
server.listen(port, () =>
  console.log(`API + WebSocket listening on http://localhost:${port}`),
);
