// POST /api/plan handler (API-02 / API-03).
//
// ItineraryInput.safeParse(req.body) -> 400 on invalid; on valid input gather
// searchPlaces candidates and run the planItinerary ladder, then respond 200
// with the (always schema-valid) itinerary.
import { Router } from "express";
import { ItineraryInput, searchPlaces } from "@roamy/core";
import { planItinerary } from "../plan.js";
import type { AppDeps } from "../app.js";

export function makePlanRouter(deps: AppDeps): Router {
  const r = Router();
  r.post("/", async (req, res) => {
    const parsed = ItineraryInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid input", issues: parsed.error.issues });
      return;
    }
    const input = parsed.data;
    const candidates = (deps.searchPlaces ?? searchPlaces)(input.destination, {
      interests: input.interests,
    });
    const itinerary = await planItinerary(
      { openai: deps.openai, model: deps.model, buildItinerary: deps.buildItinerary },
      input,
      candidates,
    );
    res.json(itinerary); // always schema-valid
  });
  return r;
}
