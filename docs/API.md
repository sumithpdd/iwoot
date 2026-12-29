# IWOOT HTTP API (product contract)

All browser data access goes through these routes with a Firebase **ID token** (`Authorization: Bearer …`), except public sell-compare pages (Server Components + Admin SDK) and MCP (`docs/MCP.md`).

Prefer **additive** changes. Breaking changes need a new path and an update here in the same PR.

## Auth

| Mechanism | Used by |
|-----------|---------|
| Firebase ID token | Web app services |
| MCP opaque token `iwootmcp_…` | Claude / Cursor |
| MCP OAuth | ChatGPT custom app |

Server ignores client-supplied `userId`.

## Inventory

| Method | Path | Notes |
|--------|------|--------|
| GET/POST | `/api/products` | List / create; creates set `schemaVersion` |
| GET/PATCH/DELETE | `/api/products/[id]` | Owner only |
| GET | `/api/products/[id]/photos/zip` | Owner zip of images |
| GET/POST | `/api/receipts` | Inventory receipts, plus grocery/household shopping receipts (`kind`, original currency, FX, discounts, VAT, deposit). Shopping saves are idempotent. Money is stored as decimals and integer minor units (`*Minor`) |
| GET/PATCH/DELETE | `/api/receipts/[id]` | |
| GET | `/api/receipts/by-product/[productId]` | |
| GET/PATCH | `/api/settings` | Home currency (default `GBP`) |
| GET | `/api/groceries` | Shopping receipts plus weekly / category / item spend and shop visits |
| GET | `/api/groceries/history` | `q`, `category`, `period` (`all`, `this_week`, `last_week`, `this_month`, `last_month`). `category=all` is ignored. `q` matches Danish till text and English names, including walnuts/valnødder |
| GET/POST | `/api/groceries/products` | Reusable grocery catalogue. Search with `q`. Products store brand, barcode, pack size, localised names, thumbnail, and image references |
| GET/PATCH | `/api/groceries/products/[id]` | Owner-only catalogue product; PATCH can set thumbnail or attach an image URL |
| POST | `/api/groceries/products/images` | Backfill missing catalogue images and receipt thumbnails. JSON `{ limit?, productId? }`. Barcode matches are `exact`; otherwise images are `representative` |
| POST | `/api/groceries/import` | Idempotent grocery import. JSON or multipart `file` + `payload`. Same shop and receipt number returns the existing transaction. Receipt image stays `missing` until bytes are stored |
| POST | `/api/groceries/receipts/[id]/attachment` | Store the original receipt image and mark `receiptImageStatus=uploaded` only after Storage succeeds |
| GET | `/api/audit` | Dry-run catalogue audit. `?migration=1` or `?notes=1` returns the read-only migration report, including notes/tags preview |
| GET | `/api/search` | `q`, optional `limit` and `offset` — unified `search_iwoot` with pagination |
| GET/POST | `/api/notes` | Structured notes. GET filters by `entityType`, `entityId`, `q`, `order` |
| GET/PATCH | `/api/notes/[id]` | Owner-only note read/update. Updates keep a revision |
| GET/POST | `/api/notes/[id]/history` | Revision diffs; POST `{ revisionNumber }` restores |
| GET/POST | `/api/tags` | User-scoped reusable tags |
| PATCH | `/api/tags/[id]` | Rename, recolour, or `{ mergeIntoTagId }` |
| GET/POST | `/api/tags/assign` | Search by tag; POST assign/remove |
| GET | `/api/projects` | Project overview for `tagId` or `q`. Includes budget totals, selected alternatives, assumptions, line-level offer kinds (including historical and conditional prices), outstanding tasks, documents, decisions, and research timeline. `timeline=1` returns research timeline |
| GET/POST | `/api/price-watches` | Price and restock watches. `kind=user_requested` is distinct from `iwoot_managed` |
| GET/POST | `/api/products/[id]/price-research` | Available vs sold, historical, unverified, conditional, or out-of-stock benchmarks; POST records stock status |
| POST | `/api/products/[id]/catalogue-image` | Reuse another product's catalogue photo with provenance. Does not copy serial or condition |
| GET | `/api/activity` | Immutable activity events. Optional `entityId` |
| GET/POST | `/api/stores`, `/api/brands` | |
| PATCH/DELETE | `/api/stores/[id]`, `/api/brands/[id]` | |
| GET/POST | `/api/want-baskets` | |
| GET/PATCH/DELETE | `/api/want-baskets/[id]` | |

## Media

| Method | Path | Notes |
|--------|------|--------|
| POST | `/api/storage/upload` | Multipart; Admin Storage under `users/{uid}/products/…`. Validates file bytes, writes display image + JPEG thumbnail, keeps HEIC original. Response includes `url`, `thumbnailUrl`, `originalUrl`, `checksum`, `width`, `height` |
| POST | `/api/storage/import-url` | JSON `{ url, folder, productId? , receiptId? }`. Durable copy of a remote image after SSRF checks; preserves `sourceUrl` |
| DELETE | `/api/storage` | JSON `{ url, thumbnailUrl?, originalUrl? }`. Owner-only delete of the object and derivatives |

## AI (server-only Gemini)

| Method | Path | Notes |
|--------|------|--------|
| POST | `/api/chat` | Stream UI messages; demo stream if no API key |
| POST | `/api/ai/product-assist` | JSON `{ fields }`; demo fields if no API key |
| POST | `/api/ai/grocery-price` | `{ query }` → `{ answer, facts, usage }`; facts from receipt history |
| POST | `/api/ai/grocery-receipt` | Multipart `file` or JSON `{ imageUrl \| base64 }` → `{ answer, draft, usage }` |

Model id: `GEMINI_MODEL` / `GOOGLE_GENERATIVE_AI_MODEL` via `lib/server/gemini-model.ts`.

## MCP

| Method | Path | Notes |
|--------|------|--------|
| POST | `/api/mcp` | Streamable HTTP MCP |
| CRUD | `/api/mcp/tokens` | Mint/revoke connector tokens |
| OAuth | `/oauth/authorize`, `/api/oauth/*` | ChatGPT |

Tool implementations: `createInventoryToolHandlers` — see `docs/MCP.md`.

## Public reference

Sell-compare venue grids are **not** per-user inventory. Served as Server Components from Admin reads of `sellComparePages` (no owner PII).
