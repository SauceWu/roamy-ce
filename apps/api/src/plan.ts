// The planItinerary ladder — the heart of Phase 3 (API-03 / API-04).
//
// validate -> call OpenAI Structured Outputs -> re-.parse() gate -> retry EXACTLY
// once -> deterministic core.buildItinerary fallback. A model failure (refusal,
// null parsed, truncation, content-filter, malformed output, or any thrown SDK
// error) NEVER produces a 500 — it always lands on the fallback.
//
// VERIFIED call pattern (03-RESEARCH.md): zodResponseFormat natively accepts
// core's zod v4 Itinerary; chat.completions.parse returns choices[0].message
// with typed .parsed (ItineraryT | null) and .refusal.
import OpenAI from "openai";
// NOTE: in openai@6.42.0 these finish-reason errors are NOT re-exported from the
// root barrel (only the API/connection errors are). They live in the `openai/error`
// entry (which re-exports `openai/core/error`). RESEARCH's root-barrel import path
// did not match this SDK build.
import {
  LengthFinishReasonError,
  ContentFilterFinishReasonError,
} from "openai/error";
import { zodResponseFormat } from "openai/helpers/zod";
import {
  Itinerary,
  type ItineraryT,
  type ItineraryInputT,
  type PlaceT,
  buildItinerary as coreBuild,
} from "@roamy/core";

export interface PlanDeps {
  openai: OpenAI;
  model: string;
  buildItinerary?: typeof coreBuild;
}

/**
 * One OpenAI Structured Outputs attempt. Returns a validated ItineraryT on
 * success, or `null` when the outcome is a retry trigger (refusal, null parsed,
 * failed re-validation, truncation, or content-filter). Genuine SDK/network
 * errors are rethrown so planItinerary's outer catch routes them to the fallback.
 */
async function callModel(
  deps: PlanDeps,
  input: ItineraryInputT,
  candidates: PlaceT[],
): Promise<ItineraryT | null> {
  try {
    const completion = await deps.openai.chat.completions.parse({
      model: deps.model, // env-driven; NEVER a literal
      messages: [
        {
          role: "system",
          content:
            "You are Roamy, a travel itinerary planner. Produce a day-by-day itinerary. " +
            "Use ONLY the provided candidate places where sensible.",
        },
        // searchPlaces candidates serialized as structured context (API-03).
        { role: "user", content: JSON.stringify({ request: input, candidates }) },
      ],
      response_format: zodResponseFormat(Itinerary, "itinerary"),
    });
    const msg = completion.choices[0]?.message;
    if (!msg || msg.refusal || !msg.parsed) return null; // refusal / empty -> retry
    const re = Itinerary.safeParse(msg.parsed); // explicit re-.parse() gate (API-04)
    return re.success ? re.data : null;
  } catch (err) {
    if (err instanceof LengthFinishReasonError) return null; // truncated -> retry
    if (err instanceof ContentFilterFinishReasonError) return null;
    throw err; // genuine error -> bubble to fallback wrapper
  }
}

/**
 * The full ladder. Always returns a schema-valid ItineraryT; never throws for a
 * generatable trip.
 */
export async function planItinerary(
  deps: PlanDeps,
  input: ItineraryInputT,
  candidates: PlaceT[],
): Promise<ItineraryT> {
  try {
    const first = await callModel(deps, input, candidates);
    if (first) return first;
    const retry = await callModel(deps, input, candidates); // EXACTLY one retry
    if (retry) return retry;
  } catch {
    // fall through to deterministic fallback — never 500 for a generatable trip
  }
  const build = deps.buildItinerary ?? coreBuild;
  return Itinerary.parse(build(input, candidates)); // deterministic fallback (API-04)
}
