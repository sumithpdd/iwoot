# IWOOT MCP capabilities

Definitive tool reference for ChatGPT, Claude, and Cursor. Chat and MCP share `createInventoryToolHandlers`.

Endpoint: `POST /api/mcp`. Setup: `docs/MCP.md`.

MCP **cannot** read ChatGPT sandbox paths or `C:\Dropbox\_iwoot_Invoices`. Pass a direct HTTPS image URL, `data:` / base64, a ChatGPT file object, or use the signed upload workflow below.

ChatGPT file transfer, as documented by OpenAI and checked against this server’s tool metadata:

- ChatGPT can inject `{ download_url, file_id, mime_type?, file_name? }` when the tool lists `file` in `_meta["openai/fileParams"]`.
- `attach_product_image` and `upload_product_image` declare that file parameter. The schema requires `download_url` and `file_id`.
- Base64 remains available for clients that can send it. It is not the ChatGPT attachment path.
- Signed PUT (`prepare_image_upload` → HTTP PUT → `finalize_media_upload`) was protocol-tested: 15-minute TTL, content-type bound, expired sessions rejected. ChatGPT chat itself was not live-tested in Phase 2; refresh the custom app after deploy and confirm in a new conversation.
- Temporary OpenAI download URLs are fetched server-side and are not stored as the permanent image address.
- Production protocol matrix: `docs/PRODUCTION_VALIDATION_REPORT.md`.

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
| `list_grocery_transactions` / `get_grocery_transaction` | Grocery receipts with line thumbnails |
| `import_grocery_receipt` | Idempotent by shop + receipt number |
| `upload_receipt_attachment` | Marks uploaded only after Storage succeeds |
| `search_grocery_products` / `upsert_grocery_product` | Catalogue separate from transactions |
| `add_product_image_reference` / `set_product_thumbnail` | `exact` vs `representative` image matches |
| `fill_missing_grocery_images` | Backfill missing catalogue and receipt thumbnails |

Search `almonds` or `Mandler`. Search `walnuts` or `valnødder`. Search `nuts` returns almonds, cashews, and walnuts. Historical purchases are not pantry stock.

## Unified search

`search_iwoot` searches I Have, I Want, groceries, receipts, notes, note revisions via note bodies, project tags, research links, specifications, purchase/warranty history, stores, brands, and listings. Grocery questions return grocery/receipt hits, not unrelated assets. Results include `limit`, `offset`, `count`, and `totalMatched`.

## Notes, tags, projects and price watches (MCP 0.7.0)

| Tool | Notes |
|------|--------|
| `create_note` / `list_notes` / `get_note` / `update_note` | Structured Markdown notes. Updates keep revisions |
| `get_note_history` / `restore_note_revision` / `search_notes` | Diffs and restore |
| `create_tag` / `list_tags` / `rename_tag` / `merge_tags` | User-scoped reusable tags; create is idempotent by slug |
| `assign_tag` / `remove_tag` / `search_by_tag` | Many-to-many assignment |
| `get_project_overview` / `get_research_timeline` | Project dashboard; alternatives are not double-counted. Budget names the selected alternative and labels out-of-stock, historical, and conditional prices |
| `list_price_history` / `record_stock_status` | Out-of-stock, sold, historical, unverified, and conditional offers are not current deals |
| `create_price_watch` / `list_price_watches` | `user_requested` restock notices are distinct from `iwoot_managed` watches |
| `reuse_catalogue_product_image` | Catalogue photo reuse with provenance; serial and condition are not copied |
| `notes_migration_dry_run` | Read-only notes/tags preview. Production apply requires approval |
| `append_product_notes` | Unchanged contract: still appends to `product.notes`, and also creates a structured note |

Read-scoped tokens receive list/get/search/project/price-history tools. Write tools stay hidden unless the token includes `write`.

## Existing resale / want tools

Unchanged: `draft_listing`, `record_live_listing`, `update_listing_status`, want research, brands, baskets, sell-compare. See `docs/MCP.md`.

Read-scoped tokens receive inventory, search, audit, receipt parse, and image list tools. Write tools stay hidden unless the token includes `write`.

Schema validation errors are returned as MCP `isError` text, for example `Required at query`. Handler errors are JSON `{ ok: false, error }`.

After deploy, refresh the ChatGPT custom app so new tools appear. Setup: `docs/CHATGPT_MCP_SETUP.md`.
