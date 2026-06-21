// requireUser — explicit forced-auth guard (Plan 06-03, T-03-08 / T-06-14).
//
// The auth seam only RESOLVES identity (Bearer -> req.user; anonymous passes
// through). requireUser is the SEPARATE gate that FORCES a logged-in identity:
// no req.user -> 401 unauthenticated; otherwise next(). It is mounted ONLY on
// save-style routes (Phase 8 /api/itineraries etc.). It is NEVER mounted on
// /api/plan — anonymous single-shot generation is a v1 product invariant that
// must not regress (T-03-08). This phase ships no save route, so the guard is
// verified in isolation here and wired by Phase 8.
import type { RequestHandler } from "express";

export const requireUser: RequestHandler = (req, res, next) => {
  if (!req.user) {
    res.status(401).json({ error: "unauthenticated" });
    return;
  }
  next();
};
