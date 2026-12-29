# IWOOT MCP (Claude, ChatGPT, Cursor)

Expose **I want** research and **I have** inventory / resale tools to external agents — same Streamable HTTP pattern as Customer Engagement Hub / Sitecore demos.

## Endpoint

```
POST https://iwoot.vercel.app/api/mcp
```

Also accepts `DELETE` for session teardown. `GET` returns 405 (clients should use POST).

Unauthenticated calls return **401** with `WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource/api/mcp"` so ChatGPT can start OAuth.

## ChatGPT (OAuth — required)

ChatGPT Apps / custom MCP **do not** accept a static `Authorization: Bearer` header from a pasted JSON client config. Use OAuth:

1. Set Vercel env **`NEXT_PUBLIC_APP_URL=https://iwoot.vercel.app`** (exact production origin; used as OAuth `issuer`).
2. ChatGPT → Settings → Apps → Developer mode / Create app / Add custom MCP server.
3. Name: **iWoot**. Server URL: `https://iwoot.vercel.app/api/mcp`.
4. Authentication: **OAuth** (not “no authentication”).
5. Continue → browser opens `/oauth/authorize` → sign in to IWOOT → **Allow access**.

Refresh steps for an existing ChatGPT app: `docs/CHATGPT_MCP_SETUP.md`.

Discovery endpoints (no auth):

| URL | Role |
|-----|------|
| `/.well-known/oauth-protected-resource/api/mcp` | Resource metadata → authorization servers |
| `/.well-known/oauth-authorization-server` | AS metadata (authorize / token / register) |
| `/oauth/authorize` | Consent UI (PKCE) |
| `/api/oauth/token` | Code → `iwootmcp_…` access token |
| `/api/oauth/register` | Optional DCR for clients that need it |

## Claude (web, desktop, mobile) — Bearer header

Custom connectors share one list across Claude web, desktop, and mobile. Available on Free / Pro / Max / Team / Enterprise (Free: one custom connector).

1. Open **[MCP settings](/mcp)** → mint an `iwootmcp_…` token (shown once).
2. Claude → **Settings → Connectors** → **Add** → **Custom → Web**.
3. **Name:** `iwoot`  
   **URL:** `https://iwoot.vercel.app/api/mcp`
4. Open **Request headers**. Header name: `Authorization`.  
   **Value:** `Bearer iwootmcp_…` — include the word `Bearer` and the space; Claude does **not** add a scheme for you.
5. Save, then turn **iwoot** on from the tools menu in a chat.

If you do not see **Request headers**, that beta has not reached your account yet — use Claude Code (below) or ChatGPT OAuth until it does.

### Claude Code

```bash
claude mcp add --transport http iwoot https://iwoot.vercel.app/api/mcp \
  --header "Authorization: Bearer iwootmcp_…your-token…"
```

### Cursor / local JSON

```json
{
  "mcpServers": {
    "iwoot": {
      "url": "https://iwoot.vercel.app/api/mcp",
      "headers": { "Authorization": "Bearer iwootmcp_…your-token…" }
    }
  }
}
```

Tokens are hashed in Firestore (`mcpAccessTokens`); revoke anytime on `/mcp`. If a token appears in a chat transcript, revoke it and mint a new one.

**Legacy env (still supported):**

```
IWOOT_MCP_TOKEN=<long-random-secret>
IWOOT_MCP_USER_ID=<your-firebase-uid>
```

Also accepted: Firebase ID token as Bearer (full read+write for that user), or `x-api-key`.

## Tools

### Inventory & resale (have)

| Tool | Purpose |
|------|---------|
| `list_inventory` | Want / have products |
| `get_product` | One product by id |
| `list_sell_compare_pages` | Resale compare slugs |
| `get_sell_compare` | Gumtree / CeX / Shpock rows |
| `draft_listing` | Draft marketplace copy |
| `record_live_listing` | Save live ad URL + £ ask |
| `update_listing_status` | not_listed / selling / sold |
| `update_have_disposition` | kept / selling / sold / gifted / recycled |
| `append_product_notes` | Append notes (legacy string plus structured note) |
| `create_note` / `list_notes` / `get_note` / `update_note` | Structured Markdown notes |
| `get_note_history` / `restore_note_revision` / `search_notes` | Revisions and search |
| `create_tag` / `list_tags` / `assign_tag` / `remove_tag` / `search_by_tag` | Project tags |
| `get_project_overview` / `get_research_timeline` | Project dashboard; selected alternatives and conditional/historical prices are labelled |
| `list_price_history` / `record_stock_status` | Available vs historical prices |
| `create_price_watch` / `list_price_watches` | Restock and price watches |
| `reuse_catalogue_product_image` | Catalogue photo reuse with provenance |
| `notes_migration_dry_run` | Read-only notes migration preview |

### Buying research (want)

| Tool | Purpose |
|------|---------|
| `list_want_research` | Baskets + want products overview |
| `get_want_details` | Full visits, benchmarks, plan |
| `upsert_want_basket` | Multi-item shopping plan |
| `upsert_want_product` | Create/update want SKU (**set `description`**, auto brand, optional `imageUrls`). **Omit unknown optionals** — do not send `undefined` |
| `create_have_product` | Create owned product **without** a prior want (`priceBought` required; supports `ownershipStatus`, `orderReference`, `retailer`) |
| `update_have_product` / `upsert_have_product` | Partial update / idempotent upsert for owned products |
| `search_products` | Search by name/brand/model/SKU/category/order ref/ownership |
| `get_product_details` | Compact or detailed product + media + relationships |
| `update_product` / `upsert_product` | Generic partial update / have upsert |
| `archive_product` | Soft-archive |
| `link_products` / `get_related_products` | Accessory / replacement / trade-in relationships |
| `list_brands` / `upsert_brand` | Brand profiles |
| `attach_brand_to_product` | Link Apple/etc. brand to a product |
| `attach_product_images` / `upload_product_image` | Store photos from **direct** image URLs, data URLs, or base64 |
| `upload_product_document` | Private receipt/invoice/warranty/contract (image or PDF) |
| `list_product_media` / `update_product_media` / `set_primary_product_image` / `remove_product_media` | Media library ops |
| `create_media_upload_session` / `finalize_media_upload` | Signed PUT upload when binary cannot go through MCP |
| `add_research_visit` | Store / online check |
| `add_price_benchmark` | UK/US price row |
| `add_research_link` | Attach URL (bookmarks only — not product photos) |
| `set_buying_plan_steps` | Buying checklist |
| `update_buying_stage` | researching → … → bought |
| `convert_want_to_have` | Mark purchased |
| `get_user_settings` / `update_user_settings` | Home currency (default GBP) |
| `list_grocery_receipts` | Shopping receipts with FX and home totals |
| `get_grocery_price_history` | Item/category prices by week or month |
| `grocery_spend_summary` | Weekly and category grocery spend |
| `ask_grocery_price` | Natural-language grocery price lookup from receipts |
| `upsert_grocery_receipt` | Save a grocery/household shopping receipt |
| `list_grocery_transactions` / `get_grocery_transaction` | Grocery transactions with VAT, deposit, discount, and image status |
| `import_grocery_receipt` | Idempotent grocery import; stores the image only when bytes are received |
| `upload_receipt_attachment` | Store the original receipt image on an existing grocery transaction |
| `search_grocery_products` / `upsert_grocery_product` | Reusable grocery catalogue |
| `add_product_image_reference` / `set_product_thumbnail` | Exact vs representative grocery images, stored separately from transactions |
| `fill_missing_grocery_images` | Backfill missing catalogue images and receipt thumbnails |
| `parse_grocery_receipt` | Read a receipt photo; infer items, English names, prices, FX |
| `list_store_visits` | Central shop names, visits, and spend |
| `search_iwoot` | Unified search; grocery questions return grocery hits |
| `search_grocery_purchases` | Danish/English grocery purchase search |
| `get_receipt` / `get_receipt_line_items` | Receipt plus extracted lines |
| `attach_product_image` / `prepare_image_upload` | Spec-named image aliases |
| `audit_inventory_catalogue` / `migration_dry_run` | Read-only quality / migration reports |

Phase 2 production protocol results: `docs/PRODUCTION_VALIDATION_REPORT.md`. ChatGPT refresh: `docs/CHATGPT_MCP_SETUP.md`.

**Photos / documents via ChatGPT / Claude**

| What | Name |
|------|------|
| Photos | **`upload_product_image`** / **`attach_product_images`** — direct `https` image file, `data:image;base64,…`, or `base64`+`mimeType` |
| Documents | **`upload_product_document`** — image or PDF; always `visibility=private` |
| Large binary clients | **`create_media_upload_session`** → client PUT → **`finalize_media_upload`** |
| Also on create/update | **`upsert_want_product`** / **`create_have_product`** field **`imageUrls`** |
| Browser / app HTTP upload | **`POST /api/storage/upload`** (multipart; Bearer Firebase ID token) |
| Zip download | **`GET /api/products/{id}/photos/zip`** |

MCP cannot read ChatGPT sandbox paths or local disk paths. Pass direct HTTPS file URLs, data URLs, or use the signed upload session. Gallery/HTML pages are **not** photos — use `add_research_link` for bookmarks.

Private media (`receipt`, `invoice`, `warranty`, `contract`, `serial_label`) never becomes a public resale image automatically.

Full tool list and the upload workflow: `docs/IWOOT_MCP_CAPABILITIES.md`.

After deploying, **refresh the ChatGPT custom app tools** so new tools appear.

## Inventory audit + photo enrich

| Tool | Role |
|------|------|
| `audit_inventory` | Missing photos, thin descriptions, wants that look owned, sold items with leftover photos |
| `update_product` | Fix descriptions/notes/model from email facts |
| `convert_want_to_have` | Want → have; supports `priceBoughtUnknown` |
| `upload_product_image` / `replace_product_images` | Direct https image files (or clear+replace) |
| Signed upload | Local/Dropbox files the server cannot path-read |

**MCP cannot** read Gmail or `C:\\Dropbox\\_iwoot_Invoices`. ChatGPT/Claude read those sources, then call MCP. Internet photos must be **direct** image URLs, not retailer gallery HTML.

> Run `audit_inventory`. Cross-check Gmail for receipts. Fix descriptions with `update_product`. Convert misfiled wants with `convert_want_to_have`. For empty photo galleries, find official product image file URLs on the web and call `upload_product_image`.

## Example prompts (Claude / ChatGPT)

> What am I researching to buy right now?

> Create my Apple iPhone Duo 1TB Night Sky as owned (iD Mobile order 150333578, received 9 Dec 2026). Handset purchase price is unverified — do not invent it. Contract is £75.99/mo for 24 months starting 8 Dec.

> Search for Spigen accessories on Amazon order 203-9640329-4709911 and link them as accessories for the Duo.

> Attach these packaging photos to the Spigen Ultra Hybrid case (direct image URLs).

> Upload the iD welcome PDF as a private contract document on the Duo.

> Mark my iPhone 16 Pro Max trade-in as trade_in_pending with Currys ref 449989261 (£540 + £50 bonus expected).

> Draft a Gumtree ad for my Sonos Move and record the live listing at &lt;url&gt; for £200.

## In-app Gemini

Signed-in dashboard chat (`POST /api/chat`) uses the **same handlers** (`lib/server/ai/inventory-tool-handlers.ts`). Prefer tools when logging research so Claude/ChatGPT and the app share one Firestore truth (`products` + `wantBaskets`).

## Code layout (no duplicates)

| Concern | Module |
|---------|--------|
| Tool implementations | `lib/server/ai/inventory-tool-handlers.ts` |
| Gemini wrapper | `lib/server/ai/inventory-tools.ts` |
| MCP registration | `lib/server/mcp/iwoot-mcp-server.ts` |
| Have create/update | `lib/server/resale/have-products.ts` |
| Search / relations / archive | `lib/server/resale/product-inventory.ts` |
| Media + signed upload | `lib/server/resale/product-media.ts` + `lib/server/storage-admin.ts` |
| Product fuzzy match | `lib/utils/match-owned-product.ts` |
| Want research domain | `lib/server/resale/want-research.ts` |
| Live listing write | `lib/server/resale/record-live-listing.ts` |
| HTTP want baskets | `/api/want-baskets` + `WantBasketService` |
| MCP token UI | `/mcp` + `McpService` |
| OAuth AS (ChatGPT) | `lib/server/mcp/oauth.ts` + `/oauth/authorize` + `/api/oauth/*` |

## Data model (short)

- **`wantBaskets`** — multi-item plan (title, visits, benchmarks, plan steps); also CRUD via `/api/want-baskets`
- **`products` type=want** — line items with `wantBasketId`, `buyingStage`, `researchVisits`, `priceBenchmarks`, `researchLinks`
- **`products` type=have** — ownership + `listingStatus` / `disposition` + sell-compare live rows
- **`mcpAccessTokens`** — hashed connector tokens (scopes `read` / `write`)
