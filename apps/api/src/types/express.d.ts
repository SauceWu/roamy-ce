// Express Request augmentation (Plan 06-03, T-06-14).
//
// The auth seam (middleware/auth.ts) RESOLVES identity from a verified Bearer
// session token and attaches the parsed claims to `req.user`. Anonymous requests
// leave `req.user` undefined. Typing it here (rather than casting at use sites)
// gives downstream save-style routes a typed, per-user identity to enforce
// ownership (the IDOR-prevention foundation for Phase 8).
//
// SessionClaimsT comes from the pure shared layer (@roamy/auth) so the token shape
// is defined exactly once across all shells. The secret/HMAC never live here.
import type { SessionClaimsT } from "@roamy/auth";

declare global {
  namespace Express {
    interface Request {
      user?: SessionClaimsT;
    }
  }
}

export {};
