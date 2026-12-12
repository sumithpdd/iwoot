---
name: add-feature
description: Walks IWOOT platform-layers, api-contract, model-calls, and security-privacy as a checklist before implementing a new feature or endpoint. Use when the user asks to add a feature, new API, new MCP tool, new page, or build something end-to-end.
---

# Add a feature (IWOOT)

Before writing code, name which skill owns each new file, then follow that skill.

## Order

1. **platform-layers** — Where does UI / route / domain / infra go?
2. **api-contract** — Additive API? `docs/API.md`? `schemaVersion`?
3. **model-calls** — Only if Gemini/chat/assist/tools are involved.
4. **security-privacy** — Auth, uploads, rules, logs, secrets.
5. Implement smallest vertical slice.
6. Finish with `npm test && npm run typecheck && npm run build`.

## Map files to skills

| New file kind | Skill |
|---------------|--------|
| `components/*`, `app/**/page.tsx`, `lib/services/*` | platform-layers |
| `app/api/**/route.ts`, `lib/types/*`, `lib/validators/*`, `docs/API.md` | api-contract |
| `lib/server/ai/*`, chat/assist routes, inventory tools | model-calls |
| `firestore.rules`, `storage.rules`, auth, storage-admin, MCP tokens | security-privacy |
| `tests/unit/**` | (testing — `docs/TESTING.md`) |

Do not invent a second backend for a new experience. Reuse `/api/*` + shared handlers.
