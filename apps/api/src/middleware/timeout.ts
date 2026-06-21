// Per-request timeout guard (API-07, threat T-03-07 DoS).
//
// Layered ABOVE the OpenAI client timeout (25s, set in openai.ts) so a hung
// request is bounded at the HTTP layer. On expiry, if nothing has been sent
// yet, respond 504. The timer is cleared on `finish`/`close` so a normal
// response never double-sends (the `!res.headersSent` guard is the safety net).
import type { RequestHandler } from "express";

export function timeoutMiddleware(ms: number): RequestHandler {
  return (_req, res, next) => {
    const t = setTimeout(() => {
      if (!res.headersSent) res.status(504).json({ error: "Request timed out" });
    }, ms);
    res.on("finish", () => clearTimeout(t));
    res.on("close", () => clearTimeout(t));
    next();
  };
}
