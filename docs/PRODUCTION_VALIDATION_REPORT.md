# Production validation report — Phase 2

Date: 26 December 2026. Production inventory was read. Catalogue corrections, Sonos record creation, image caching writes, and migrations were **not** applied.

## Deployment status

| Item | Value |
|------|--------|
| Production URL | https://iwoot.vercel.app |
| Current deployment | https://iwoot-j7ailquq9-novo-wallet.vercel.app |
| Deployment id | `dpl_6xMvaYkNWmSTabrLGXijWHD6mKMU` |
| Git commit | `ce37581a5690fe001022e3b19264cc4b97ae0df8` |
| Previous Phase 2 runtime | `4fee5ae07ae4f8b9425c6a107ab1bff96c04a4e6` (`dpl_vZPjebstxqaFbx5HKPxfiBza66Lg`) |
| Status | Ready, aliased to production |
| MCP server | `iwoot` `0.5.0`, 90 tools |
| OAuth issuer | `https://iwoot.vercel.app` |

Authenticated MCP, grocery, image, and UI checks were first run against `4fee5ae`. After `ce37581` deployed, production was rechecked: login 200, unauthenticated API/MCP 401, 90 tools, 27 products, 3 grocery receipts, the eight Føtex queries, and receipt details showing **AI usage not recorded**.

Automated checks on the Phase 2 tree: `npm test` 79/79, `npm run typecheck` passed, `npm run build` passed (existing `<img>` lint warning on grocery receipt photos).

Environment names present in Vercel Production: Firebase public vars, `FIREBASE_SERVICE_ACCOUNT_JSON`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, `IWOOT_MCP_TOKEN`, `IWOOT_MCP_USER_ID`, `NEXT_PUBLIC_APP_URL`. Missing: `GEMINI_INPUT_USD_PER_MILLION`, `GEMINI_OUTPUT_USD_PER_MILLION`. Costs are therefore reported as unavailable, not zero.

## Authenticated UI validation

Unauthenticated `/dashboard` redirected to `/login`. The login form rendered. Authenticated checks used the authorised Firebase account through a Firebase ID token (same Auth path as the web app). HTTP 200 alone was not treated as success.

| Check | Result | Evidence |
|-------|--------|----------|
| Login page and unauthenticated redirect | Pass | Login form; dashboard redirected to `/login` |
| Product dashboard and thumbnails | Pass | 27 products; I Have cards with photos |
| Catalogue data-quality audit | Pass | Missing photos 0; external URLs 4 on have items; missing invoices 11; unreconciled grocery receipts 1 |
| Grocery dashboard and search | Pass | 3 shopping receipts; this week £175.28; `Mandler` returned Salling almonds |
| Receipt details and line editing | Pass | Føtex `2105-51-773-5` opened; `Salling mandler 200 g` entered edit with Save; edit was not saved |
| Receipt reconciliation | Pass | `2105-51-773-5` reconciled, difference 0.00 DKK, 34 lines. `2105-238-770-2` needs review, difference 0.56 DKK |
| Image upload | Pass | Production JPEG upload returned a thumbnail; fake `.jpg` bytes rejected with `File content is not a recognised image or PDF` |
| URL import | Pass | Authenticated import stored a durable copy, thumbnail, and `sourceUrl`; add-product dialog imported a Google logo URL |
| HEIC preview | Pass | Production HEIC upload returned JPEG preview, thumbnail, and retained HEIC original |
| Primary / reorder controls | Pass | Product dialog showed Set primary and move up/down |
| Clipboard paste | Partial | Dialog help text and paste handler are present; live clipboard image bytes were not independently driven. File upload and URL import were exercised |
| Product history and warranty | Pass | History tab showed purchase date and “Warranty expiry: not recorded” |
| Mobile and desktop layouts | Pass | Desktop dashboard; mobile header actions wrap to icons; quality counts remain readable |

Grocery receipts on production still have `lastAiUsage: null` because they were saved before usage capture. After `ce37581`, Føtex `2105-51-773-5` details show **AI usage not recorded**. Live grocery-price lookup returned 995 tokens, `estimatedCostUsd: null`, success true, model `gemini-flash-latest`. The UI formats a null cost as `cost unavailable`.

## MCP capability verification

Protocol: Streamable HTTP `initialize`, `tools/list`, and `tools/call` against `https://iwoot.vercel.app/api/mcp`.

- Unauthenticated MCP: **401**
- All 90 tools discovered with input schemas
- Declared MCP `outputSchema` is absent on every tool; successful results are JSON text payloads. This is a remaining schema limitation
- Read-scoped token: 40 tools; `search_iwoot` and `list_product_images` present; `prepare_image_upload` and `update_product` hidden; token revoked after the test
- Missing `search_iwoot` query returned: `MCP error -32602: Input validation error: Invalid arguments for tool search_iwoot: Required at query`
- `get_want_details` succeeded with `query: "Sonos Arc Ultra"`
- `get_sell_compare` succeeded with a slug from `list_sell_compare_pages`
- Search hits include titles, evidence, receipt numbers, and record ids
- Write success (throwaway product, then deleted): `add_product_image_from_url`, `list_product_images`, `set_primary_product_image`, `remove_product_image`
- Signed upload: `prepare_image_upload` returned a URL with a 15-minute TTL; JPEG PUT 200; wrong Content-Type PUT 403; expired session finalize returned `Upload session expired`
- Production inventory remained 27 products after throwaway cleanup
- ChatGPT custom app was **not** live-tested in a ChatGPT conversation

### File transfer actually tested

| Path | Tested? | Result |
|------|---------|--------|
| Browser multipart upload | Yes | Thumbnail + magic-byte reject |
| HTTPS URL import | Yes | Durable copy + provenance |
| HEIC bytes | Yes | JPEG preview, original retained |
| MCP signed PUT | Yes | 15-minute session, content-type bound |
| MCP URL attach | Yes | Throwaway product write succeeded |
| ChatGPT `_meta["openai/fileParams"]` `download_url` | Metadata only | Declared on attach/upload tools; ChatGPT chat not exercised |
| Raw ChatGPT attachment bytes / base64 | Not assumed | Base64 remains available for clients that can send it |
| ChatGPT performing a signed PUT | Not assumed | Works for a client that can HTTP PUT |

### MCP test matrix

Matrix calls used production `/api/mcp`. Read tools used representative arguments. Write tools used empty-args / no-mutation error paths unless noted in the follow-up section above. Live Gemini receipt/image parses were skipped in the matrix; empty-args error paths were tested.

| Tool | Kind | Discovered | Input schema | Protocol result |
|------|------|------------|--------------|-----------------|
| `list_inventory` | read | yes | yes | ok, count 15 |
| `get_product` | read | yes | yes | ok |
| `list_sell_compare_pages` | read | yes | yes | ok |
| `get_sell_compare` | read | yes | yes | error path in matrix; follow-up with slug ok |
| `list_want_research` | read | yes | yes | ok |
| `get_want_details` | read | yes | yes | error path in matrix; follow-up with query ok |
| `list_brands` | read | yes | yes | ok, count 11 |
| `search_products` | read | yes | yes | ok, count 6 |
| `audit_inventory` | read | yes | yes | ok |
| `get_product_details` | read | yes | yes | ok |
| `get_related_products` | read | yes | yes | ok, count 0 |
| `list_product_media` | read | yes | yes | ok |
| `get_user_settings` | read | yes | yes | ok |
| `list_grocery_receipts` | read | yes | yes | ok, count 3 |
| `get_grocery_price_history` | read | yes | yes | ok, count 1 |
| `grocery_spend_summary` | read | yes | yes | ok |
| `ask_grocery_price` | read | yes | yes | empty-args error path; live lookup verified over HTTP |
| `list_store_visits` | read | yes | yes | ok |
| `search_iwoot` | read | yes | yes | ok, count 2 |
| `list_receipts` | read | yes | yes | ok, count 7 |
| `search_receipts` | read | yes | yes | ok, count 1 |
| `get_receipt` | read | yes | yes | ok |
| `get_receipt_line_items` | read | yes | yes | ok, 34 Føtex lines |
| `search_grocery_purchases` | read | yes | yes | ok |
| `list_grocery_purchases` | read | yes | yes | ok, count 39 |
| `get_grocery_purchase_history` | read | yes | yes | ok, count 1 |
| `get_grocery_receipt_items` | read | yes | yes | ok |
| `compare_grocery_prices` | read | yes | yes | ok, count 1 |
| `get_grocery_spending` | read | yes | yes | ok |
| `audit_grocery_receipts` | read | yes | yes | ok, count 3 |
| `find_unprocessed_receipts` | read | yes | yes | ok, count 0 |
| `audit_inventory_catalogue` | read | yes | yes | ok |
| `find_missing_product_information` | read | yes | yes | ok |
| `audit_product_images` | read | yes | yes | ok |
| `migration_dry_run` | read | yes | yes | ok, dryRun true |
| `get_product_history` | read | yes | yes | ok |
| `parse_grocery_receipt` | read | yes | yes | `Receipt image is required` |
| `list_product_images` | read | yes | yes | ok |
| `process_receipt` | read | yes | yes | `Receipt image is required` |
| `upload_receipt` | read | yes | yes | `Receipt image is required` |
| `update_user_settings` | write | yes | yes | empty-args error path |
| `upsert_grocery_receipt` | write | yes | yes | empty-args error path |
| `draft_listing` | write | yes | yes | empty-args error path |
| `record_live_listing` | write | yes | yes | empty-args error path |
| `update_listing_status` | write | yes | yes | empty-args error path |
| `upsert_want_basket` | write | yes | yes | empty-args error path |
| `upsert_want_product` | write | yes | yes | empty-args error path |
| `create_have_product` | write | yes | yes | empty-args error path |
| `update_have_product` | write | yes | yes | empty-args error path |
| `upsert_have_product` | write | yes | yes | empty-args error path |
| `upsert_brand` | write | yes | yes | empty-args error path |
| `attach_brand_to_product` | write | yes | yes | empty-args error path |
| `attach_product_images` | write | yes | yes | empty-args error path |
| `update_product` | write | yes | yes | empty-args error path |
| `upsert_product` | write | yes | yes | empty-args error path |
| `archive_product` | write | yes | yes | empty-args error path |
| `link_products` | write | yes | yes | empty-args error path |
| `upload_product_image` | write | yes | yes | empty-args error path |
| `replace_product_images` | write | yes | yes | empty-args error path |
| `upload_product_document` | write | yes | yes | empty-args error path |
| `update_product_media` | write | yes | yes | empty-args error path |
| `set_primary_product_image` | write | yes | yes | empty-args error path; throwaway success later |
| `remove_product_media` | write | yes | yes | empty-args error path |
| `create_media_upload_session` | write | yes | yes | empty-args error path |
| `finalize_media_upload` | write | yes | yes | missing session `Upload session not found`; expired session rejected |
| `add_research_visit` | write | yes | yes | empty-args error path |
| `add_price_benchmark` | write | yes | yes | empty-args error path |
| `add_research_link` | write | yes | yes | empty-args error path |
| `set_buying_plan_steps` | write | yes | yes | empty-args error path |
| `update_buying_stage` | write | yes | yes | empty-args error path |
| `convert_want_to_have` | write | yes | yes | empty-args error path |
| `update_have_disposition` | write | yes | yes | empty-args error path |
| `append_product_notes` | write | yes | yes | empty-args error path |
| `prepare_image_upload` | write | yes | yes | empty-args error path; valid session TTL 15 minutes |
| `attach_product_image` | write | yes | yes | empty-args error path; ChatGPT file schema present |
| `add_product_image_from_url` | write | yes | yes | missing product `Product not found`; throwaway success later |
| `update_image_metadata` | write | yes | yes | empty-args error path |
| `reorder_product_images` | write | yes | yes | empty-args error path |
| `remove_product_image` | write | yes | yes | empty-args error path; throwaway success later |
| `attach_product_document` | write | yes | yes | empty-args error path |
| `cache_external_product_images` | write | yes | yes | empty-args error path; not applied to production |
| `prepare_document_upload` | write | yes | yes | empty-args error path |
| `reconcile_receipt` | write | yes | yes | empty-args error path |
| `reprocess_receipt` | write | yes | yes | empty-args error path |
| `link_receipt_to_product` | write | yes | yes | empty-args error path |
| `upsert_grocery_purchase` | write | yes | yes | empty-args error path |
| `update_receipt_line` | write | yes | yes | empty-args error path |
| `enrich_product` | write | yes | yes | empty-args error path |
| `update_product_purchase_details` | write | yes | yes | empty-args error path |
| `append_product_history` | write | yes | yes | empty-args error path |

## Grocery regression (production)

Receipt `2105-51-773-5` (`B7L8GTi6nUznvErOUhCk`), Føtex Valby, 23 December 2026. No duplicate grocery receipts were created. Catalogue still has 3 shopping receipts.

| Query | Result |
|-------|--------|
| Did I buy almonds? | `Salling almonds 200 g`, 19.69 DKK, qty 1, receipt `2105-51-773-5` |
| Did I buy almonds on my last grocery trip? | Same receipt and line |
| Mandler | Same |
| Salling Mandler | Same |
| Cashewnødder | `Cashew nuts`, 115.14 DKK, receipt `2105-51-773-5` |
| Cashew nuts | Same |
| Nuts | Both cashew 115.14 DKK and almonds 19.69 DKK on `2105-51-773-5` |
| What did I purchase from Føtex Valby on 23 December? | Both Føtex receipts that day: `2105-51-773-5` and `2105-238-770-2` |

`search_iwoot` evidence example: `Salling mandler 200 g / Salling almonds 200 g · receipt 2105-51-773-5`, hit id `B7L8GTi6nUznvErOUhCk:Salling mandler 200 g`.

## Production data-quality audit (read-only)

Live catalogue: 27 products, 15 have, 7 receipts, 3 shopping receipts. Image probe found 0 broken URLs. No duplicate product names. No missing purchase dates. Purchase groups: none.

| Finding | Count | Notes |
|---------|-------|-------|
| Products without images | 0 | |
| Broken image links | 0 | Range GET probe |
| External image URLs needing cache | 9 products | Dashboard have-only count is 4 |
| Incorrect primary thumbnails (receipt/serial as primary) | 0 | |
| Missing receipts / invoices on have items | 11 | |
| Unreconciled receipt lines | 1 receipt | `2105-238-770-2`, difference 0.56 DKK |
| Missing purchase dates | 0 | |
| Purchase date equals record creation | 7 | Confirm against invoices before changing |
| Duplicate or conflicting products | 0 | |
| Incorrect currency or price | 1 | Samsung AU9000 `priceBought` 0 |
| Missing purchase group allocations | 15 have items | |
| Missing warranty expiry | 13 have items | iPhone 15 Pro and iPad Pro have expiry dates |

### External images

| Product id | Name | Host |
|------------|------|------|
| `2YQ6tUxtHEDzl3p2kqrJ` | Brother DK-22205 | www.mercamaterial.es |
| `2uqikVVjyZfD5pfjsp8e` | Sonos Era 100 SL pair | media.sonos.com |
| `8SfA1FEdpKx137eYVKHh` | Sonos Arc Ultra Black (want) | media.sonos.com |
| `AiwPwULe9j3KbCC3gZPD` | Brother QL-820NWB | www.brother.com.au |
| `JSgOmX1wSRKOIBDTuNM8` | Audio-Technica AT6012 (want) | s3.us-east-1.amazonaws.com |
| `XaKKVWc6BqoTo7BAYs7h` | Samsung QN990F (want) | www.spatialonline.co.uk |
| `rUawuhMZY0LquhBhrBTA` | Sonos Arc Black | media.sonos.com |
| `vzIvRWeVQbp142eccZWn` | Samsung R95H (want) | media.johnlewiscontent.com |
| `zWF9GPpmmjRMKTsH8jUL` | Sony BRAVIA 9 II (want) | resources.sevenoakssoundandvision.co.uk |

### Missing invoices (have)

Brother DK-22205, Sonos Era 100 SL pair, Sonos Move, Brother QL-820NWB, Logitech MX Keys Mini, Braun Series 5, Ray-Ban RB3768, Samsung AU9000, Victrola Stream Pearl, Sonos Arc Black, Nebula Cosmos Max 4K.

`C:\Dropbox\_iwoot_Invoices` was empty, so invoices could not be matched.

### Purchase date equals createdAt

Braun Series 5 (2026-12-07), Brother DK-22205 (2026-12-07), Brother QL-820NWB (2026-12-07), Samsung AU9000 (2026-12-04), Victrola Stream Pearl (2026-11-28), Logitech MX Keys Mini (2026-11-10), Sonos Move (2026-08-16). These may be real purchase dates. Do not change them without invoice evidence.

## Proposed correction report

No production writes until approval. Before → after values below are proposals only.

### 1. Cache external product images

- Before: 9 products hotlink retailer/manufacturer CDNs
- After: durable Firebase copies, original URL kept as `sourceUrl`
- Action: `cache_external_product_images` with `dryRun: true` first, then apply only if approved
- Evidence: hosts listed above; current URLs responded to the probe

### 2. Føtex receipt `2105-238-770-2`

- Before: printed total 207.20 DKK; qty-aware line sum 207.76 DKK; difference 0.56 DKK; status needs review
- Lines: Dualet outdoor fresh qty 1 paid 18.05; Salling æble brik qty 2 paid 4.10; Tertre du Moulin qty 1 paid 181.51
- After: inspect the receipt photo and correct the one line that is wrong. Do not invent which field is wrong
- Evidence: receipt photo on the production record; qty 2 on apple juice makes a non-qty sum 203.66, which is farther from 207.20

### 3. Samsung AU9000 price

- Before: `priceBought` 0, currency unset, date 2026-12-04
- After: leave unchanged until an invoice or order confirmation is available
- Evidence: live product `d5GfmFvrC1ZIgYYjWQSW`

### 4. Missing invoices and warranties

- Before: 11 have items without invoice/receipt; 13 without warranty expiry
- After: attach invoices only when files are provided; set warranty only from invoice or manufacturer evidence
- Do not backfill warranties from memory

### 5. Purchase dates that match createdAt

- Before: 7 dates listed above
- After: keep current dates unless an invoice shows a different purchase date

### 6. Grocery Føtex `2105-51-773-5`

- Before/after: no change. Almonds and cashews are present and searchable. Do not reprocess or duplicate

## Sonos Sub 4 / Era 300 proposal

Current owned Sonos records: Arc Black (2022-10-02, £629.30), Move Gen 1 (2026-08-16, £349), Era 100 SL pair (2026-12-19, £238). Arc Ultra is a want. No Sub 4, Era 300, or One Gen 2 records. `migration_dry_run` hints: missing `Sub 4` and `Era 300`.

Owner-stated purchase (invoice not found in the empty invoice folder):

- Store: Richer Sounds
- Date: 30 November 2026
- Receipt: CS2110252403
- Cash paid: £1,200 for the upgrade
- Trade-in: original Sonos Move and two Sonos One Gen 2 speakers
- New items: Sonos Sub 4 Black; Sonos Era 300 Black, quantity 2

Proposed records, after approval only:

| Record | Proposed values |
|--------|-----------------|
| Purchase group | One group id for receipt CS2110252403; `purchaseGroupTotal` **1200 GBP**; `allocatedCost` left unset on every member so the £1,200 is not counted three times |
| Have: Sonos Sub 4 Black | qty 1; date 2026-11-30; store Richer Sounds; receipt CS2110252403; `priceBought` unset / not individually allocated |
| Have: Sonos Era 300 Black | qty 2, or two records with qty 1, same group and date; no invented split of the £1,200 |
| Trade-in | Keep Move history; after approval mark Move as traded in. Do not invent a Move or One Gen 2 allowance. One Gen 2 speakers are not currently in inventory |
| Photos | Official manufacturer stock only, labelled as stock, until owner photos exist. Sources: [Sub 4 media kit](https://newsroom.sonos.com/assets/237679/), [Era 300 media kit](https://newsroom.sonos.com/en/assets/237146/) |
| Warranty | Sonos UK terms of sale state a two-year commercial warranty. If 30 November 2026 is confirmed, proposed expiry **2028-11-30**. Richer Sounds advertises a 6-year extension for VIPs; do not store 6 years unless the invoice shows it |

Do not copy current Richer Sounds shelf prices into `priceBought`. Those prices are not the £1,200 upgrade total.

## Remaining limitations

- ChatGPT custom app refresh and a live ChatGPT conversation were not performed here
- MCP tools do not declare `outputSchema`
- ChatGPT file transfer is implemented as `download_url` metadata; live ChatGPT attachment delivery is unverified
- Older grocery receipts have no stored AI usage; details now show “AI usage not recorded”
- Gemini USD rates are unset, so cost is unavailable
- Invoice folder empty; Sonos receipt CS2110252403 not independently verified
- Clipboard paste UI path was not separately instrumented
- Grocery receipt photos still use `<img>`
- Signed-upload ownership was verified in code and same-user protocol tests; a second Firebase user was not used

## Actions requiring approval

1. Cache the 9 external product images
2. Inspect and correct Føtex `2105-238-770-2` (0.56 DKK)
3. Provide invoices for missing receipts, Samsung AU9000 price, and the 7 createdAt-matching purchase dates
4. Create the Sonos Sub 4 / Era 300 purchase group as proposed, without individual price splits
5. Mark the existing Move as traded in, if that matches the 30 November upgrade
6. Refresh the ChatGPT IWOOT custom app (`docs/CHATGPT_MCP_SETUP.md`)
7. Set Gemini USD rate env vars only when the billed rates are known

Stop here. No production data corrections have been applied.
