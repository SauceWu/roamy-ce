// Unified error middleware (API-07, threat T-03-06 Information Disclosure).
//
// Registered LAST in the app.use chain. Express 5 auto-forwards rejected async
// promises here. We log the message SERVER-SIDE only and return a generic body
// — NEVER `res.json(err)` and never the OPENAI_API_KEY or the raw upstream
// (OpenAI) error, which can carry request details. The key lives only in
// openai.ts and is never referenced here.
import type { ErrorRequestHandler } from "express";

export const errorMiddleware: ErrorRequestHandler = (err, _req, res, _next) => {
  // Server-side log only; never surfaced to the client.
  console.error("[api] unhandled error:", err?.message ?? err);
  if (res.headersSent) return;
  res.status(500).json({ error: "Internal error" }); // generic; no key, no upstream body
};
