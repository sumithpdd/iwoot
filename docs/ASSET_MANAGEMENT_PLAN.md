# IWOOT personal asset management — implementation plan

Audit date: 2026-12-01. Extends current Next.js 14 + Firebase Auth + Admin Firestore/Storage + MCP architecture (`docs/ARCHITECTURE.md`).

## Current state (audit summary)

| Area | Today |
|------|--------|
| Auth | Firebase Auth client; API Bearer ID token / MCP `iwootmcp_` / OAuth |
| Inventory | `products` want\|have; denormalized brand + `brandId` |
| Research | Embedded visits/benchmarks/links; `wantBaskets` |
| Receipts | `receipts` + optional Storage images/PDFs; linked via `receiptId` |
| Resale | `listingStatus` / `disposition`; `sellComparePages` |
| Media | `POST /api/storage/upload`; MCP `attach_product_images` (URL → Storage) |
| MCP | Shared `createInventoryToolHandlers`; Chat + MCP same tools |
| Gaps | No multi-unit assets, purchase transactions, document library, warranty entities, trade-in entity, structured notes/timeline, Dropbox import, invoice OCR |

### Phase 1 bug (fixed in this pass)

MCP `upsert_want_product` wrote `targetPrice: undefined` / `description: undefined` into Firestore creates. Fix: `stripUndefinedDeep` on repository writes + `pickDefined` so omitted optionals are not present; partial updates no longer null-out omitted fields.

## Target collections (additive)

Preserve existing `products` / `receipts` / `wantBaskets`. Add:

| Collection | Role |
|------------|------|
| `purchaseTransactions` | Invoice-level purchase (retailer, totals, currency, links) |
| `documents` | Shared files (invoice PDF/photo, warranty cert, …) with checksum |
| `warranties` | One+ per product (provider, dates, verification) |
| `productNotes` | Categorised notes (not only `products.notes`) |
| `productEvents` | Append-only timeline |
| `tradeIns` | Multi-out / multi-in trade-in deals |

`products` extensions (optional fields, backwards compatible): `serialNumber`, `tags`, `purchaseTransactionId`, `ownershipStatus`, `unitLabel`, `purchaseDateVerified`, currency fields, `documentIds[]`.

Ownership states map onto / extend `disposition` + `listingStatus` (ordered / owned / selling / sold / traded_in / gifted / returned / recycled).

## Phases

1. **MCP Firestore write hygiene** — sanitize + have create/update tools + tests *(this PR)*  
2. **Schema + migrations** — types, validators, dry-run Admin migrators in `.local-admin/`  
3. **Documents** — `documents` CRUD, Storage paths `users/{uid}/documents/{docId}/…`, attach to products/transactions without file duplication  
4. **Warranties + history** — entities + dashboard APIs; migrate `warrantyExpiry` / `notes`  
5. **Trade-ins** — `tradeIns` + ownership transitions; listing withdraw flags  
6. **MCP/search** — remaining tools from PRD §9–10; pagination  
7. **UI** — asset dashboard, product tabs, document library, global search  
8. **Sonos reconciliation** — dry-run report then apply (Arc/Ones/Move/Sub/Era/Victrola)  
9. **Automated tests** — vitest unit + API integration where feasible  
10. **Docs + deploy** — MCP upload workflows, Dropbox local import script (dry-run), security rules  

## Dropbox

Remote Vercel **cannot** read `C:\Dropbox\_iwoot_Invoices`. Plan:

1. Web multi-file upload to `/api/documents`  
2. Local `.local-admin/import-dropbox-invoices.mjs --dry-run` walking Brand/Year folders  
3. Optional Dropbox OAuth later (env-based, never hardcoded)

## Document / MCP upload workflow

| Client | How |
|--------|-----|
| Web app | Multipart → `/api/storage/upload` or `/api/documents` |
| Claude / Cursor | Direct image/PDF HTTPS URL or `data:` → `attach_product_images` / future `upload_product_document` |
| ChatGPT | Same URL/data path; refresh app tools after deploy. No local filesystem paths |

## Sonos acceptance (phase 8)

Verify before write: Arc + 2× One (CS2110233542), Move `9syGqmGXxk7DLrh9qznP`, Sub/Eras (CS2110252403), basket `2dcibWZR2PUHMwnH20dr`, Victrola `dqQHz5HYNXHDLVh79vIU`, trade-in 2026-11-30. Produce reconciliation report (missing / duplicate / conflict) before apply.

## Security

Per-user Admin writes after token verify; Storage under `users/{uid}/…`; documents never public; redact card data; checksums for duplicate imports; confirm before destructive bulk ops.

## Deliverables checklist

- [x] Phase 1 sanitize + `create_have_product` / `update_have_product`  
- [x] P0 MCP: search / partial update / upsert / archive / details  
- [x] P0 media: upload image+document, list/update/primary/remove, signed upload session  
- [x] P1 relationships: `link_products` / `get_related_products`  
- [ ] Schema migrations (dry-run)  
- [ ] Document library (standalone `documents` collection)  
- [ ] Warranty dashboard  
- [ ] Trade-in entity + contract finance fields  
- [ ] Purchase transaction / order-level discounts  
- [ ] UI dashboards  
- [ ] Sonos reconciliation report + apply  
- [x] Docs updated for P0 MCP surface  
