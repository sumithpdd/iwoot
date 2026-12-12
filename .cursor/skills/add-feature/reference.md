# Add feature — walkthrough

1. State the user-facing outcome in one sentence (IWOOT language: want/have, receipt, sell-compare, MCP).
2. List files you will touch and the skill for each.
3. Confirm no client Firestore/Storage.
4. If API changes: draft additive response; update `docs/API.md`.
5. If model: demo path + usage log + domain prompt module.
6. If media: private by default; user-scoped path.
7. Add/adjust tests under `tests/unit/`.
8. Run `npm test && npm run typecheck && npm run build`.
