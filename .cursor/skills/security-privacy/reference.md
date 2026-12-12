# Security & privacy — checklist

- [ ] No client Firestore/Storage SDK imports outside Auth (`lib/firebase/config.ts`)
- [ ] Rules remain deny-all for client; Admin paths only
- [ ] API ignores client-supplied `userId` / uses verified uid
- [ ] Storage paths user-scoped; SSRF checks for remote media URLs
- [ ] Logs: uid + error/usage only — no bodies, no keys
- [ ] `.env.local`, service accounts, `.local-admin` with live data stay gitignored
- [ ] Headers still present in `next.config.js`
- [ ] Personal inventory: no scraping contacts; provide delete via product/receipt APIs

## Out of scope for this personal app (document, do not fake)

- Multi-tenant HMAC admin cookie (`ADMIN_SESSION_SECRET`) — IWOOT uses Firebase Auth + MCP tokens
- Shared DB rate-limit documents across many server instances — not shipped yet
- Single-use browser model tokens locked to one purpose — not shipped; Gemini key stays server-side
