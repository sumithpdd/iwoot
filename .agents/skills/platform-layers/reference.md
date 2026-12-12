# Platform layers — checklist

- [ ] New UI uses a `*Service` (or existing service method), not raw `fetch("/api/…")` in components
- [ ] New route: `runtime = "nodejs"`, `getUidFromRequest` / MCP auth, ignore client `userId`
- [ ] Prompt / product rules live under `lib/server/ai` or `lib/server/resale`, not in `route.ts`
- [ ] New infra file starts with `import "server-only"`
- [ ] No second copy of inventory tools or `matchOwnedProduct`
- [ ] Sell-compare pages stay Server Components reading via Admin repository (or API), not client Firestore
