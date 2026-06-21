// Boot entrypoint: the ONLY place env is read and the real OpenAI client is
// constructed. readEnv() -> makeOpenAIClient(env) -> buildApp(deps) -> listen.
import type { DatabaseSync } from "node:sqlite";
import { readEnv } from "./env.js";
import { makeOpenAIClient } from "./openai.js";
import { buildApp } from "./app.js";
import { openDb } from "./db/client.js";
import { createItineraryRepo } from "./db/itineraries.js";

const env = readEnv();
const openai = makeOpenAIClient(env);
// Wire the real node:sqlite persistence: open the db at the env path, build the
// repository, inject it into the app (Phase 8 DI). Tests inject an in-memory repo.
//
// SF-02: a failed openDb (missing dir, bad permissions) otherwise crashes with a
// bare Node SqliteDatabaseOpenError that omits the path. Wrap it to log the
// (non-secret) ROAMY_DB_PATH so the failure is diagnosable, then exit non-zero.
let db: DatabaseSync;
try {
  db = openDb(env.ROAMY_DB_PATH);
} catch (e) {
  console.error(
    `[api] Fatal: cannot open database at "${env.ROAMY_DB_PATH}". ` +
      `Check ROAMY_DB_PATH and the directory's existence/permissions.\n`,
    e,
  );
  process.exit(1);
}
const itineraryRepo = createItineraryRepo(db);
const app = buildApp({
  openai,
  model: env.OPENAI_MODEL,
  botToken: env.TELEGRAM_BOT_TOKEN, // injected (SF-01); optional (SF-02)
  sessionSecret: env.SESSION_SECRET, // injected (SF-01); REQUIRED identity key
  itineraryRepo, // injected (Phase 8); real node:sqlite repo
});

const server = app.listen(env.PORT, () => {
  console.log(`roamy-api on http://localhost:${env.PORT}`);
});

// SF-03: graceful shutdown. Under WAL, writes land in the -wal file and are only
// checkpointed back into the main db on db.close(). On SIGTERM/SIGINT (container /
// systemd stop), stop accepting connections then close the db (implicit WAL
// checkpoint) so the -wal file is merged and the next boot needs no recovery.
let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return; // ignore a second signal during teardown
  shuttingDown = true;
  console.log(`[api] ${signal} received, closing gracefully...`);
  server.close(() => {
    db.close(); // triggers the WAL checkpoint
    process.exit(0);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
