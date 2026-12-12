---
name: api-contract
description: Enforces IWOOT HTTP API contract rules when adding or changing an endpoint, Firestore document shape, response schema, MCP tool payload, or public sell-compare JSON. Use when the user mentions API, OpenAPI, schema version, breaking change, additive fields, validators, or docs/API.md.
---

# API contract (IWOOT)

## Rules

1. `/api/*` (+ MCP tools backed by the same handlers) is the product contract.
2. Prefer **additive** fields. Breaking changes get a new path or explicit version and an update to `docs/API.md` in the same change.
3. Stored inventory docs set `schemaVersion` (`PRODUCT_SCHEMA_VERSION`). Bump only when the stored shape breaks.
4. One validation story: `lib/validators/*` (+ Zod in UI for UX). Types in `lib/types/*` stay aligned.
5. Public/shared reads (sell-compare) return a **public shape** — no email, private media, MCP secrets.
6. Demo/fixtures for AI endpoints keep the same JSON/stream shape when Gemini is offline.

## Checklist

See [reference.md](reference.md).
