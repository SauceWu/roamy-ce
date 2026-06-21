// /api/auth routes — register / login / telegram (AUTH-02 / AUTH-03).
//
// These are the token-ISSUING endpoints. Roamy is the identity authority: it
// hashes passwords with argon2id (server-side), verifies Telegram initData with a
// server-side HMAC (the bot token never leaves the server), and signs its OWN
// compact session token with SESSION_SECRET. The response body carries ONLY the
// token — never the secret, the argon2 hash, the plaintext password, or the bot
// token (T-06-13).
//
// Identity-resolution (Bearer -> req.user) is the auth seam's job and is NOT
// applied here; these routes MINT tokens, they do not consume them.
import { Router } from "express";
import {
  CredentialsInput,
  TelegramLoginInput,
  type SessionClaimsT,
} from "@roamy/auth";
import { signSession } from "../auth/sign.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import {
  createAccountStore,
  type AccountStore,
  type UserRecord,
} from "../auth/store.js";
import { verifyInitData } from "../middleware/auth.js";

// Session lifetime. Short-ish; refresh/rotation is a later concern (Phase 8).
const SESSION_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

export interface AuthRouterDeps {
  sessionSecret: string;
  botToken?: string;
  // Account store is injectable for tests; defaults to a fresh in-memory store.
  store?: AccountStore;
}

/** Build claims for a user and sign a session token. */
function issueToken(user: UserRecord, secret: string): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const claims: SessionClaimsT = {
    sub: user.id,
    iss: "roamy-api",
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SEC,
    ver: 1,
  };
  return signSession(claims, secret);
}

/** Extract the Telegram numeric user id from a verified initData query string. */
function telegramUserId(initData: string): string | null {
  const params = new URLSearchParams(initData);
  const userJson = params.get("user");
  if (!userJson) return null;
  try {
    const parsed = JSON.parse(userJson) as { id?: number | string };
    if (parsed.id === undefined || parsed.id === null) return null;
    return String(parsed.id);
  } catch {
    return null;
  }
}

export function makeAuthRouter(deps: AuthRouterDeps): Router {
  const { sessionSecret, botToken } = deps;
  const store = deps.store ?? createAccountStore();
  const r = Router();

  // POST /register — create an email/phone + password account, issue a token.
  r.post("/register", async (req, res) => {
    const parsed = CredentialsInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid_credentials" });
      return;
    }
    const { email, phone, password } = parsed.data;
    // Pre-flight duplicate check for the common (non-racing) case so we can skip
    // the expensive hash entirely on an obvious dup.
    if (email && store.findByEmail(email)) {
      res.status(409).json({ error: "already_registered" });
      return;
    }
    if (phone && store.findByPhone(phone)) {
      res.status(409).json({ error: "already_registered" });
      return;
    }
    const passwordHash = await hashPassword(password);
    // hashPassword is async (~100-500ms argon2), so two concurrent requests for
    // the same email can BOTH pass the pre-flight check above and reach
    // createUser — only one wins, the other throws. The store's uniqueness error
    // (and, in Phase 8, a Postgres unique-constraint violation) must map to the
    // SAME 409 contract, NOT bubble up to errorMiddleware as a 500 (BL-01 TOCTOU).
    let user: UserRecord;
    try {
      user = store.createUser({
        email: email ?? undefined,
        phone: phone ?? undefined,
        passwordHash,
      });
    } catch {
      res.status(409).json({ error: "already_registered" });
      return;
    }
    res.status(201).json({ token: issueToken(user, sessionSecret) });
  });

  // POST /login — verify credentials, issue a token. Uniform 401 (anti-enumeration).
  r.post("/login", async (req, res) => {
    const parsed = CredentialsInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid_credentials" });
      return;
    }
    const { email, phone, password } = parsed.data;
    const user = email
      ? store.findByEmail(email)
      : phone
        ? store.findByPhone(phone)
        : null;
    // Same 401 whether the user is absent or the password is wrong — never reveal
    // which (T-06-11). We still run verifyPassword only when we have a hash.
    const ok =
      user?.passwordHash != null &&
      (await verifyPassword(user.passwordHash, password));
    if (!user || !ok) {
      res.status(401).json({ error: "invalid_credentials" });
      return;
    }
    res.status(200).json({ token: issueToken(user, sessionSecret) });
  });

  // POST /telegram — verify initData server-side, SSO into an account, issue token.
  r.post("/telegram", (req, res) => {
    const parsed = TelegramLoginInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid_init_data" });
      return;
    }
    const { initData } = parsed.data;
    // Server-side HMAC verification; the bot token never leaves the server.
    if (!botToken || !verifyInitData(initData, botToken)) {
      res.status(401).json({ error: "invalid_init_data" });
      return;
    }
    const tgId = telegramUserId(initData);
    if (!tgId) {
      res.status(401).json({ error: "invalid_init_data" });
      return;
    }
    // SSO: reuse the existing account for this Telegram id, else create one.
    const user =
      store.findByTelegramId(tgId) ?? store.createUser({ telegramId: tgId });
    res.status(200).json({ token: issueToken(user, sessionSecret) });
  });

  return r;
}
