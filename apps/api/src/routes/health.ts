// GET /health (API-06) — liveness probe for the mobile/web/telegram shells and
// any load balancer. Mounted at "/health" in buildApp, so GET "/" here answers
// GET /health. Returns a tiny, stateless { status: "ok" } body.
import { Router } from "express";

export const healthRouter: Router = Router();
healthRouter.get("/", (_req, res) => {
  res.json({ status: "ok" });
});
