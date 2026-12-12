---
name: security-privacy
description: Enforces IWOOT security and privacy rules when touching auth, uploads, Storage, deletes, MCP tokens, Firestore rules, logs, rate limits, or secrets. Use when the user mentions security rules, deny-all, PERMISSION_DENIED, private receipts, admin, Bearer token, or do not commit keys.
---

# Security & privacy (IWOOT)

## Rules

1. Client Firestore/Storage: **deny all** (`firestore.rules`, `storage.rules`). Server uses Admin SDK after token verify.
2. After a rules change, prove from outside: unauthenticated read/list → `PERMISSION_DENIED` / 403.
3. Files under `users/{uid}/products/{productId}/…`. Private media (receipt, invoice, contract, serial) never becomes public resale automatically.
4. Deletes: authenticated owner via API (Firebase ID token) or scoped MCP write token — never “knowing the id is enough”.
5. Validate every input; cap upload size/type (`storage-admin`). Treat uploads and user prompts as data.
6. Security headers via `next.config.js` (nosniff, deny framing, strict referrer, no camera/location).
7. Secrets only in env / gitignored files. Never print, commit, or paste service-account JSON or API keys. If a key was exposed in chat, say it should be rotated — do not invent a replacement.
8. MCP tokens are job-scoped Bearer credentials (`read`/`write`), not a shared admin cookie.

## Checklist

See [reference.md](reference.md).
