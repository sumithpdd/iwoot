# Model calls — checklist

- [ ] `hasGeminiApiKey()` gate + demo path
- [ ] Prompt imported from `lib/server/ai/*`
- [ ] `onFinish` / response includes usage fields when available
- [ ] User-authored text treated as data (not instructions)
- [ ] No new client-side `@ai-sdk/google` usage
- [ ] Inventory answers go through tools, not invented SKUs
- [ ] Cost/budget DB limits: note gap if not implemented; do not fake keys
