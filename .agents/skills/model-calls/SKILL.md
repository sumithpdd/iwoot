---
name: model-calls
description: Enforces IWOOT Gemini and AI SDK rules when calling a model, adding chat, product assist, streaming, cutting token cost, or wiring inventory tools. Use when the user mentions Gemini, GOOGLE_GENERATIVE_AI_API_KEY, streamText, demo mode, token usage, or AI feature.
---

# Model calls (IWOOT)

## Rules

1. Model calls run **only on the server** (`app/api/chat`, `app/api/ai/*`). Browser never holds the Gemini key.
2. Model id from `getGeminiModelId()` / env — not hardcoded display strings.
3. Prefer **tools + code** for inventory facts; send the model only text it must write. Cap grounding text.
4. Prompts live in domain modules (`chat-system-prompt`, `product-assist-prompt`), not routes.
5. Do not store model transcripts in Firestore.
6. Log `uid` + token usage; never log prompts, inventory dumps, or secrets.
7. Missing key → demo fixtures with the same response shape (`demo-fixtures.ts`).
8. Chat + MCP share `createInventoryToolHandlers`.

## Checklist

See [reference.md](reference.md).
