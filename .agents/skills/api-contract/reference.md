# API contract — checklist

- [ ] Endpoint listed or updated in `docs/API.md`
- [ ] Request validated (auth + body schema / `lib/validators`)
- [ ] Response shape documented; additive only unless versioned
- [ ] Firestore write uses `stripUndefinedDeep` / `pickDefined`
- [ ] New product creates include `schemaVersion`
- [ ] MCP tool wired through `createInventoryToolHandlers` (not a one-off)
- [ ] Public sell-compare payload strips owner-private fields
