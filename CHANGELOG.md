# Changelog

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
