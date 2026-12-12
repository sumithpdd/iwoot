---
name: platform-layers
description: Enforces IWOOT four-layer architecture (UI, API, domain, infra) when adding a page, route, library module, sell-compare experience, MCP UI, or chat surface. Use when the user asks where code belongs, adds a Next.js page or API route, or says layers, architecture, or do not put Firestore in the client.
---

# Platform layers (IWOOT)

## Layers

| Layer | Where | May do |
|-------|--------|--------|
| UI | `components/`, `app/**/page.tsx` | Call `lib/services/*.service.ts` only |
| API | `app/api/**/route.ts` | Auth, validate, status codes, stream |
| Domain | `lib/server/resale/`, `lib/server/ai/` | Product rules, prompts, MCP/chat handlers |
| Infra | `lib/server/repositories/`, `storage-admin`, `firebase-admin`, `gemini-model` | Admin SDK, Storage, model client — `server-only` |

## Rules

1. UI never imports repositories, Admin SDK, or Storage.
2. Routes never embed long prompts or scoring — import from domain.
3. New experiences (sell-compare, `/mcp`, chat) reuse the same API/domain; no parallel backend.
4. One tool surface: `createInventoryToolHandlers`.
5. One product matcher: `matchOwnedProduct`.

## Checklist

See [reference.md](reference.md).
