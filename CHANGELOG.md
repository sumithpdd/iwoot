# Changelog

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
