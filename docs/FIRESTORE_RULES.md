# Firestore & Storage security rules (IWOOT)

## Policy

**Deny all client SDK access.** The browser uses Firebase **Auth only**. Every inventory read/write goes through Next.js API routes with the **Admin SDK**.

Canonical rule files in the repo:

- `firestore.rules`
- `storage.rules`

Deploy with Firebase CLI or paste into the console.

## Prove from outside (after deploy)

Unauthenticated clients must fail:

1. Firestore: `get` / `list` on `products` (or any collection) → `PERMISSION_DENIED`
2. Storage: list objects in the bucket without Admin credentials → `403` / `PERMISSION_DENIED`

Authenticated client SDK Firestore/Storage calls must also fail (the web app must not use those SDKs for data).

## Why not owner-based client rules?

Owner-based rules allowed a second write path that bypassed API validators. Architecture requires one contract: `/api/*` + Admin SDK.

## Related

- `docs/ARCHITECTURE.md`
- `docs/SECURITY.md`
- `AGENTS.md`
- Skill: `.cursor/skills/security-privacy`
