// SINGLE secret-custody point (API-01 / T-03-01).
//
// This is the ONLY file in src/ that reads the OPENAI_API_KEY into the OpenAI
// client. No other source file references `apiKey`. The key is never logged and
// never returned in any HTTP response. A 25s client timeout keeps the OpenAI
// call below the per-request Express timeout (added in Plan 02) so the
// deterministic fallback path can run before the request is cut.
import OpenAI from "openai";
import type { Env } from "./env.js";

export function makeOpenAIClient(env: Env): OpenAI {
  return new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: 25_000 });
}
