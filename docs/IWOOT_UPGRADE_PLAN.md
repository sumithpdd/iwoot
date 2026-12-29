# IWOOT upgrade plan — images, receipts, groceries, MCP

Inspection date: 26 December 2026. Production data was read, not mutated.

## Current architecture

```
UI (components / dashboard) → lib/services/* → app/api/* → domain (lib/server/resale|ai|groceries) → infra (repositories, storage-admin, gemini-model)
```

- Auth: Firebase ID token in the browser. Firestore and Storage are deny-all to clients; Admin SDK after Bearer verify (Firebase ID token or MCP token).
- Inventory lives in `products` (`type: want | have`), `receipts` (`kind: inventory | grocery | household`), `stores`, `brands`.
- Product media already stores `ProductImageEntry` objects with optional `id`, `mediaCategory`, `isPrimary`, `checksum`, `sizeBytes`. Legacy string URLs still work.
- Chat and MCP share `createInventoryToolHandlers`.
- Grocery receipts convert original currency (DKK etc.) to home currency via Frankfurter.
- Media upload: `POST /api/storage/upload`, MCP `upload_product_image` / `attach_product_images`, signed session `create_media_upload_session` → PUT → `finalize_media_upload`.
- MCP cannot read `C:\Dropbox\_iwoot_Invoices` or other local Windows paths.

## Existing MCP capabilities (before this upgrade)

Inventory, want research, resale, brands, media (upload/list/primary/remove/signed session), grocery list/history/spend/ask/upsert/parse, store visits. Tool names: `docs/MCP.md`.

Missing relative to the upgrade spec: spec-named aliases (`prepare_image_upload`, `search_iwoot`, receipt get/line items, grocery search across translations), image reorder, durable re-cache of hotlinked URLs, catalogue dry-run covering receipts/purchase dates, purchase-group cost allocation.

## Confirmed root causes

### Issue A — images

- Local MCP **does** support attach/upload/primary/remove, but the live ChatGPT app was audited against an older deployed tool list, and several spec names were not registered.
- Product cards used `images[0]`, not `isPrimary`, so a receipt could remain the thumbnail even after a product photo was attached.
- If no image was marked primary, attach set the first stored image as primary even when it was a receipt.
- Some Brother photos are still external URLs (retailer CDNs). They need a durable cache; production write requires explicit approval.

### Issue B — Føtex Valby 23 December 2026 almonds

Live receipt `2105-51-773-5` **does** contain:

- `Salling mandler 200 g` / English `Salling almonds 200 g`, quantity 1, 19.69 DKK
- `Cashewnødder` / English `Cashew nuts`, 115.14 DKK (quantity stored as 1 on the live record; pack size was not printed in the structured fields)

The later “did I buy almonds?” miss was a **search** failure, not a missing save:

1. `list_grocery_receipts` returns header totals only — no line items.
2. `search_products` / `list_inventory` search assets, not grocery lines.
3. `grocerySearchNeedles` only expanded milk/bread. A natural-language query such as “Did I buy almonds on my last grocery trip?” did not tokenise, so `hay.includes(fullQuery)` failed.
4. There was no `search_iwoot` tool that searches groceries and receipts together.

Do not invent cashew pack size. Reprocessing must not duplicate the receipt.

### Issue C — Sonos Sub 4 / Era 300

Live `type: have` inventory includes Arc, Arc Ultra (want), Era 100 SL pair, Move. No Sub 4 or Era 300 records. Do not fabricate them. Multi-item invoices need `purchaseGroupId` plus allocated cost so one invoice total is not counted once per speaker.

## Database / schema changes (additive)

No `schemaVersion` bump: all stored fields are additive.

**Product**

- Image: `sourceUrl`, `width`, `height`; extra media categories (`personal_photo`, `accessories`, `defect`, `lifestyle`, `ai_enhanced`)
- Have: `dateUnknown`, `purchaseGroupId`, `allocatedCost`, `purchaseGroupTotal`, `tradeInCredit`
- `historyEvents[]`, `warrantyRegistered`, `warrantyReminderDate`, `warrantyDocumentIds`

**Receipt / grocery line**

- Receipt: `receiptDateUnknown`, `purchaseDate`, `deliveryDate`, `documentDate`, `receiptTime`, `processingStatus`, `reconciliation`, `ocrConfidence`, `lastAiUsage`
- Line: `packSize`, `unit`, `brand`, `barcode`, `quantityUnknown`, `packSizeUnknown`, `aliases`, `subcategory`, `sourceLine`, `extractionConfidence`, `reconciliationStatus`, `lineTotal`

Unknown purchase/receipt dates stay unknown. They are never filled with today’s date.

## Implementation phases

1. Document (this file).
2. Grocery synonym search, receipt get/line items, reconciliation, European decimals, no invented date/qty.
3. Primary product-photo thumbnail, durable URL import, reorder, MCP image aliases, drag/drop/paste/camera.
4. Catalogue audit (read-only), `search_iwoot`, purchase groups, history/warranty fields.
5. Dashboard quality summary, receipt detail reconciliation, grocery search UI.
6. MCP + API docs, changelog, tests A–G, `npm test && npm run typecheck && npm run build`.
7. Dry-run migration only. No production writes without approval.

## Phase 2 — deployment, live validation, data quality

Phase 2 keeps production inventory unchanged until the owner approves corrections.

- Authenticated UI: login, dashboard, groceries, receipt line edit, product history, image controls, mobile header. Results: `docs/PRODUCTION_VALIDATION_REPORT.md`.
- Image pipeline: Sharp thumbnails, HEIC preview, optimisation, magic-byte checks, provenance, duplicate checksum, signed URL expiry, upload retry. Production HEIC, JPEG, URL import, and fake-byte reject were verified.
- MCP protocol: Streamable HTTP `tools/list` and `tools/call` against production `/api/mcp` (90 tools, server `0.5.0`). ChatGPT file transfer uses `_meta["openai/fileParams"]` with a temporary `download_url`. Direct attachment bytes and browser-style signed PUT are not assumed for every ChatGPT session.
- ChatGPT refresh steps: `docs/CHATGPT_MCP_SETUP.md`. Live ChatGPT chat was not exercised.
- Production URL: https://iwoot.vercel.app. Validated runtime `4fee5ae07ae4f8b9425c6a107ab1bff96c04a4e6`; current report deploy `ce37581a5690fe001022e3b19264cc4b97ae0df8`.
- Production data corrections, Sonos purchase-group writes, and destructive migrations wait for explicit approval. Proposed corrections are in the validation report.

## Phase 2b — product research, project tags, rich notes and history

Inspection date: 28 December 2026. Migration applied the same evening after approval.

### Confirmed current shape

- Pre-migration, product notes were a single `notes` string. 27 of 28 products had notes; none had structured tags.
- Eleven products contained the marker `Project tag: HomeEntertainment 2027 upgrade`.
- After apply: 27 `notesLegacySnapshot` copies, 32 structured notes, one shared tag on 11 products. `product.notes` was kept unchanged.
- Owned Beosound A5 `RIYsMvvqU0VemrjKcdbs` records 13 April 2026, Copenhagen Airport, 8,400 DKK / £978.60, invoice AIR10654. Serial `37763776` appears in notes; the `serialNumber` field is empty. Do not copy that serial or condition onto the wanted second unit.
- Wanted second A5 `XNqajR9fnzYyFeqdEC7b` has no images. Smart Home Sounds £899 was out of stock on 28 December 2026. Target £799. Separate £649 open-box listing is historical/unverified.
- Sonos Sub 4 and Era 300 are still absent as product records. Do not invent allocations, serials, or purchase data.

### Additive design

- Collections: `notes`, `noteRevisions`, `tags`, `priceWatches`, `activityEvents`.
- Product additive fields: `tagIds`, `notesLegacySnapshot`, `notesPreview`, `alternativeGroupId`, `catalogueImageProductId`, `catalogueImageProvenance`.
- Price benchmarks gain retailer, SKU, stock, condition, verification, shipping, cashback, and historical flags. Sold, out-of-stock, historical, unverified, and conditional offers stay out of currently available deals.
- After migration, the project dashboard lists products from `tagIds` and builds the research timeline from structured notes. Duplicate virtual legacy blobs are skipped once a snapshot or structured note exists.
- `append_product_notes` still appends to `product.notes` and also creates a structured note.
- Apply snapshots `notes` into `notesLegacySnapshot` unchanged, splits dated notes only when two or more dated headings are reliable, otherwise keeps a Legacy note with unknown event date, and converts project markers into one shared tag without duplicating slugs. HTTP/MCP still expose dry-run only.

### Constraints for this phase

- Deploy and the production notes/tags migration ran on 28 December 2026 after explicit approval.
- Local Firebase is production. UI write tests against live data need the same approval.

## Constraints

- Do not mutate production Firestore/Storage from this upgrade unless the user approves.
- Do not expose the Dropbox invoice folder on public APIs.
- Local invoice import stays in gitignored `.local-admin` / `scripts`.
