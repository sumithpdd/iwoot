# Changelog

## 2026-12-28 — Product research, tags, structured notes

- Structured notes with Markdown, revisions, restore, pin/archive, and a spacious product-details notes workspace.
- User-scoped project tags and a project dashboard that does not double-count alternative products.
- Price benchmarks record stock, condition, and verification. Out-of-stock, sold, historical, unverified, and conditional offers are not current deals.
- Project dashboard shows current/target prices, outstanding tasks, decisions, documents, and a research timeline from existing notes.
- MCP `0.7.0` adds notes, tags, project, price-watch, and catalogue-image reuse tools. `append_product_notes` stays compatible.
- Notes/tags migration applied after approval: 27 legacy snapshots, 32 structured notes, one `HomeEntertainment 2027 upgrade` tag on 11 products. `product.notes` was kept unchanged.
- Production MCP recovered after Markdown sanitizer imports were kept off the server notes path.
- Project dashboard latest decisions read `Decision:` lines from structured notes. User-requested restock alerts attach to the wanted product, not the owned unit.
- Project budget names the selected alternative and labels out-of-stock, historical, and conditional counted prices.

## 2026-12-28 — Grocery image backfill, MCP 0.6.1

- Missing grocery catalogue images and receipt-line thumbnails can be filled from barcode lookups or labelled representative Commons/Open Facts photos.
- Juice flavour, gluten-free pasta brand, and Libero variant stay unconfirmed; those products get representative images only.
- Grocery history `category=all` no longer hides snacks such as valnødder.
- MCP server `0.6.1` adds `fill_missing_grocery_images`. Refresh the ChatGPT custom app after deploy.

## 2026-12-28 — Grocery catalogue, receipt import, MCP 0.6.0

- Reusable `groceryProducts` catalogue with localised names, brand, barcode, pack size, thumbnails, and image references stored separately from grocery transactions.
- Shopping receipts keep decimal amounts and integer minor units, plus VAT, discount, refundable deposit, and payment method.
- Duplicate grocery imports are detected by shop and receipt number. The original receipt image is marked uploaded only after Storage succeeds.
- Cross-language grocery search includes walnuts/valnødder. Grocery history, receipt details, and search hits can show product thumbnails.
- MCP server `0.6.0` exposes `list_grocery_transactions`, `get_grocery_transaction`, `import_grocery_receipt`, `upload_receipt_attachment`, `search_grocery_products`, `upsert_grocery_product`, `add_product_image_reference`, and `set_product_thumbnail`. Refresh the ChatGPT custom app after deploy.

## 2026-12-26 — Phase 2 deployment, image pipeline, MCP validation

- Thumbnail generation, HEIC-to-JPEG preview with original retained, and large-image optimisation via Sharp.
- Upload bytes are checked by magic number; signed upload sessions expire after 15 minutes and are bound to the authenticated user and product.
- Duplicate images are skipped by checksum or source URL. Failed browser uploads retry transient errors.
- Grocery store-and-date search returns the matching Føtex receipts with the original receipt number.
- MCP read aliases `list_product_images`, `process_receipt`, and `upload_receipt` are available to read-scoped tokens. `upload_receipt` now requires an image.
- Receipt reconciliation no longer treats every extracted grocery line as unresolved.
- AI cost is reported as unavailable when Gemini pricing environment variables are missing.
- Grocery receipt details always show an AI usage row, including “AI usage not recorded” for older receipts.
- Dashboard header actions remain usable on a narrow mobile viewport.
- Production validation, MCP matrix, grocery regression, and approval-gated correction proposals: `docs/PRODUCTION_VALIDATION_REPORT.md`.

## 2026-12-26 — Images, receipts, groceries, MCP

- Grocery search matches Danish till text and English names (`Mandler` / almonds, `Cashewnødder` / cashew nuts, nuts).
- Receipt extraction keeps unknown dates, quantities, and pack sizes unknown. European decimal commas are parsed.
- Receipt reconciliation reports extracted lines, unresolved lines, and total difference.
- Product cards use the best product photograph, not a receipt or serial image.
- Image metadata, reorder, durable URL import, drag/drop, paste, and camera capture.
- MCP aliases and new tools for search, receipts, groceries, catalogue audit, and signed uploads.
- Dashboard data-quality summary.
- Purchase groups allocate one invoice total across several owned items.
- Dry-run migration report. Production data is not mutated by the upgrade itself.
