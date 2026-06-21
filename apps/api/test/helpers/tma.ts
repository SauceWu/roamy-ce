// Shared test helper (Plan 05-01): build a valid `Authorization: tma <initData>`
// header so /api/plan route tests pass the now-REAL authSeam.
//
// SF-01: the seam now receives the bot token via DI (buildApp({ botToken })),
// not process.env. Tests build the app with `botToken: TEST_BOT_TOKEN` and sign
// initData with the same token via validTmaHeader().
import crypto from "node:crypto";

export const TEST_BOT_TOKEN = "test-bot-token:AA";

/** Fixed session-signing secret for buildApp(deps) in tests (SF-01 DI). */
export const TEST_SESSION_SECRET = "test-session-secret-0123456789";

/** Sign a fresh initData query string and return the full `tma ...` header value. */
export function validTmaHeader(botToken = TEST_BOT_TOKEN): string {
  const params = new URLSearchParams({
    user: '{"id":42,"first_name":"Test"}',
    auth_date: String(Math.floor(Date.now() / 1000)),
  });
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  params.set("hash", hash);
  return `tma ${params.toString()}`;
}
