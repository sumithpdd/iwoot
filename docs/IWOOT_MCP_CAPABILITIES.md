# IWOOT MCP capabilities

Definitive tool reference for ChatGPT, Claude, and Cursor. Chat and MCP share `createInventoryToolHandlers`.

Endpoint: `POST /api/mcp`. Setup: `docs/MCP.md`.

MCP **cannot** read ChatGPT sandbox paths or `C:\Dropbox\_iwoot_Invoices`. Pass a direct HTTPS image URL, `data:` / base64, or use the signed upload workflow below.

## Upload workflow

1. **Bytes available** (base64 or a public HTTPS image file): `attach_product_image` / `upload_product_image` / `add_product_image_from_url`.
2. **Client cannot send bytes**: `prepare_image_upload` (alias of `create_media_upload_session`) → HTTP PUT to the signed URL → `finalize_media_upload`.
3. **Browser**: authenticated `POST /api/storage/upload`.
4. Gallery HTML pages are not images. Extract the file URL first.

Repeating the same image (checksum or source URL) does not create a duplicate.

Private media stays private. AI-enhanced or stock photos are not evidence of owned-item condition.

## Products

| Tool | Notes |
|------|--------|
| `list_inventory` / `get_product` / `search_products` | Existing inventory |
| `update_product` / `upsert_have_product` / `create_have_product` | Partial / idempotent writes |
| `audit_inventory` | Missing photos, thin descriptions, document thumbnails, missing dates |
| `audit_inventory_catalogue` / `find_missing_product_information` | Dry-run catalogue audit |
| `enrich_product` | Partial enrichment; do not silently swap models |
| `get_product_history` / `append_product_history` | Timeline |
| `update_product_purchase_details` | Purchase date, group, allocated cost, warranty |
| `migration_dry_run` | Read-only remediation report |

Unknown purchase dates stay unknown. They are never filled with the IWOOT record creation date.

## Images

| Tool | Notes |
|------|--------|
| `prepare_image_upload` | Signed PUT session |
| `attach_product_image` / `upload_product_image` | URL, data URL, or base64 |
| `add_product_image_from_url` | Durable import with SSRF checks |
| `list_product_images` / `list_product_media` | Metadata |
| `update_image_metadata` / `update_product_media` | Tags, category, visibility |
| `set_primary_product_image` | Primary flag |
| `reorder_product_images` | Order by mediaId |
| `remove_product_image` / `remove_product_media` | Safe remove |
| `audit_product_images` | Missing / external / receipt thumbnails |
| `cache_external_product_images` | Dry-run by default |
| `attach_product_document` / `upload_product_document` | Private documents |

Default card thumbnail is the best product photograph, not a receipt or serial label.

## Receipts

| Tool | Notes |
|------|--------|
| `list_receipts` / `search_receipts` / `get_receipt` | Headers and full receipt |
| `get_receipt_line_items` | Extracted lines |
| `process_receipt` / `parse_grocery_receipt` / `upload_receipt` | Extract only; does not save |
| `upsert_grocery_receipt` | Save; same shop + number is idempotent |
| `reconcile_receipt` | Line totals vs printed total |
| `reprocess_receipt` | Dry-run by default; no duplicate purchases |
| `find_unprocessed_receipts` | Image saved but lines missing |
| `link_receipt_to_product` | Attach receipt to a have item |
| `prepare_document_upload` | Signed document upload |
| `update_receipt_line` | Correct one line |

A receipt is not fully processed merely because its image was stored.

## Groceries

| Tool | Notes |
|------|--------|
| `list_grocery_purchases` / `search_grocery_purchases` | English and Danish till names |
| `get_grocery_purchase_history` / `get_grocery_price_history` | Dates, prices, receipt ids |
| `get_grocery_receipt_items` | Lines for one receipt |
| `ask_grocery_price` | Natural-language price question |
| `compare_grocery_prices` | Cheapest shop in history |
| `get_grocery_spending` / `grocery_spend_summary` | Spend |
| `audit_grocery_receipts` | Unprocessed / unreconciled |
| `upsert_grocery_purchase` | Alias of upsert |

Search `almonds` or `Mandler`. Search `nuts` returns almonds and cashews. Historical purchases are not pantry stock.

## Unified search

`search_iwoot` searches I Have, I Want, groceries, receipts, notes, warranties, stores, brands, research, and listings. Grocery questions return grocery/receipt hits, not unrelated assets.

## Existing resale / want tools

Unchanged: `draft_listing`, `record_live_listing`, `update_listing_status`, want research, brands, baskets, sell-compare. See `docs/MCP.md`.

After deploy, refresh the ChatGPT custom app so new tools appear.
