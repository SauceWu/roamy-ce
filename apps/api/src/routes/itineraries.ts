// /api/itineraries routes — saved-itinerary CRUD (PLACE-02 backend).
//
// This router is the product convergence point for Phase 8. It is mounted by
// buildApp BEHIND requireUser, so by the time any handler runs `req.user` is
// guaranteed present (no req.user -> 401 was returned upstream). Every record is
// keyed by `req.user.sub`; the route never lets a caller name another user.
//
// Two security red lines are enforced here (driven by the repo's null/false):
//   - IDOR (T-08-06): getById/deleteById carry `userId = req.user.sub` into the
//     repo, which filters `id = ? AND user_id = ?`. Another user's record reads
//     back null / deletes false.
//   - No existence leak (T-08-07): a missing record AND another user's record are
//     mapped to the SAME 404 not_found — never a "forbidden" code, never a
//     different code (a forbidden status would itself leak that the id exists). The
//     route cannot distinguish "yours-absent" from "someone-else's".
//
// Illegal input (T-08-09): repo.save runs Itinerary.parse and throws on an
// illegal blob; the POST handler catches that -> 400 invalid_itinerary (NOT 500).
import { Router } from "express";
import type { ItineraryRepository, SavedItinerary } from "../db/itineraries.js";

/** Public wire shape for a saved itinerary (no userId leaked to the client). */
function toWire(s: SavedItinerary) {
  return { id: s.id, createdAt: s.createdAt, itinerary: s.itinerary };
}

export function makeItinerariesRouter(deps: {
  itineraryRepo: ItineraryRepository;
}): Router {
  const r = Router();
  const repo = deps.itineraryRepo;

  // Save: key by the authenticated user; illegal body -> 400 (parse throws in save).
  r.post("/", (req, res) => {
    const userId = req.user!.sub;
    let saved: SavedItinerary;
    try {
      saved = repo.save(userId, req.body);
    } catch {
      res.status(400).json({ error: "invalid_itinerary" });
      return;
    }
    res.status(201).json(toWire(saved));
  });

  // List: user-scoped, newest-first (the repo guarantees ordering).
  r.get("/", (req, res) => {
    const userId = req.user!.sub;
    const list = repo.listByUser(userId);
    res.json({ itineraries: list.map(toWire) });
  });

  // Get one: another user's / absent record -> uniform 404 (no existence leak).
  r.get("/:id", (req, res) => {
    const userId = req.user!.sub;
    const saved = repo.getById(userId, req.params.id);
    if (!saved) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.json(toWire(saved));
  });

  // Delete one: own existing record -> 204; another user's / absent / ALREADY-DELETED
  // -> uniform 404 (no existence leak). DELETE is idempotent at the STATE level (the
  // row is gone either way), but the STATUS CODE is not: the first DELETE returns 204
  // and a repeat returns 404 — clients must handle BOTH (don't assume a repeat 204).
  r.delete("/:id", (req, res) => {
    const userId = req.user!.sub;
    const ok = repo.deleteById(userId, req.params.id);
    if (!ok) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(204).end();
  });

  return r;
}
