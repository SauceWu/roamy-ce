// buildApp(deps) — dependency-injected Express factory (Pattern 1).
//
// The OpenAI client (and optionally searchPlaces/buildItinerary) are injected so
// tests can pass a duck-typed fake and never touch env, the network, or a real
// key. cors / per-request timeout / unified error middleware / /health are added
// in Plan 02 — the factory is intentionally left composable, not stubbed here.
import express, { type Express } from "express";
import cors from "cors";
import type OpenAI from "openai";
import type {
  searchPlaces as coreSearch,
  buildItinerary as coreBuild,
} from "@roamy/core";
import { makePlanRouter } from "./routes/plan.js";
import { makeAuthRouter } from "./routes/auth.js";
import { makeItinerariesRouter } from "./routes/itineraries.js";
import { healthRouter } from "./routes/health.js";
import { allowedOrigins } from "./middleware/cors.js";
import { timeoutMiddleware } from "./middleware/timeout.js";
import { errorMiddleware } from "./middleware/error.js";
import { makeAuthSeam } from "./middleware/auth.js";
import { requireUser } from "./middleware/requireUser.js";
import type { ItineraryRepository } from "./db/itineraries.js";

export interface AppDeps {
  openai: OpenAI;
  model: string;
  searchPlaces?: typeof coreSearch;
  buildItinerary?: typeof coreBuild;
  requestTimeoutMs?: number;
  // Injected Telegram bot token (SF-01 DI). Optional (SF-02): when absent the
  // auth seam 401s every tma request instead of failing at boot.
  botToken?: string;
  // Injected session-signing secret (SF-01 DI). Used by the auth seam to verify
  // Bearer session tokens and by /api/auth to sign them. Never read from env here.
  sessionSecret: string;
  // Injected persistence seam for saved itineraries (Phase 8 DI). Like openai /
  // sessionSecret it is passed in, never constructed here — index.ts wires the
  // real node:sqlite repo; tests inject an in-memory one.
  itineraryRepo: ItineraryRepository;
}

export function buildApp(deps: AppDeps): Express {
  const app = express();
  // Composition order (Plan 06-03): cors -> json -> timeout -> /health ->
  // authSeam (GLOBAL, identity resolution) -> /api/auth -> /api/plan ->
  // errorMiddleware (LAST). credentials:false + a bounded allowlist (no wildcard).
  app.use(cors({ origin: allowedOrigins(), credentials: false }));
  app.use(express.json({ limit: "1mb" }));
  app.use(timeoutMiddleware(deps.requestTimeoutMs ?? 30_000));
  app.use("/health", healthRouter);
  // authSeam is mounted GLOBALLY (no longer only in front of /api/plan). It only
  // RESOLVES identity: Bearer -> verify + attach req.user; tma -> HMAC verify;
  // anonymous -> pass through (T-03-08). It NEVER forces login — forcing is the
  // job of the separate forced-auth guard in the middleware directory, mounted
  // only on save-style routes (Phase 8) and NEVER on the anonymous /api/plan path.
  app.use(
    makeAuthSeam({ botToken: deps.botToken, sessionSecret: deps.sessionSecret }),
  );
  // Token-issuing routes (register/login/telegram).
  app.use("/api/auth", makeAuthRouter({
    sessionSecret: deps.sessionSecret,
    botToken: deps.botToken,
  }));
  // Anonymous single-shot generation. Deliberately NOT behind a forced-auth guard.
  app.use("/api/plan", makePlanRouter(deps));
  // Saved-itinerary CRUD. requireUser is mounted ONLY here (the Phase 6 forced-auth
  // seam): no req.user -> 401 before any handler runs. It is NEVER on /api/plan
  // (T-03-08). Every record is keyed by req.user.sub inside the router.
  //
  // tma flow (SF-01): /api/itineraries accepts ONLY a Bearer session token (only
  // Bearer populates req.user). A `tma <initData>` request passes the auth seam's
  // HMAC check but does NOT set req.user (by design — see auth.ts), so it is 401'd
  // here by requireUser even with perfectly valid, fresh initData. A Telegram Mini
  // App client MUST first exchange its initData for a Bearer session via
  // POST /api/auth/telegram, then use that Bearer to reach /api/itineraries.
  app.use(
    "/api/itineraries",
    requireUser,
    makeItinerariesRouter({ itineraryRepo: deps.itineraryRepo }),
  );
  app.use(errorMiddleware); // LAST — sanitized 500, catches Express 5 async rejections
  return app;
}
