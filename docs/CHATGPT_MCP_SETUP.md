# ChatGPT MCP setup for IWOOT

Refresh the existing IWOOT custom app after a production deploy. Do not paste tokens, OAuth secrets, or Firebase keys into ChatGPT notes or this document.

## Endpoint

```
https://iwoot.vercel.app/api/mcp
```

Transport: Streamable HTTP (`POST`). Unauthenticated calls return **401** with `WWW-Authenticate` so ChatGPT can start OAuth.

Discovery (no auth):

| URL | Role |
|-----|------|
| `https://iwoot.vercel.app/.well-known/oauth-protected-resource/api/mcp` | Resource metadata |
| `https://iwoot.vercel.app/.well-known/oauth-authorization-server` | Authorization server metadata |
| `https://iwoot.vercel.app/oauth/authorize` | Sign-in and consent |

## Authentication

ChatGPT custom MCP apps use **OAuth**, not a pasted `Authorization: Bearer` header.

1. Production should have `NEXT_PUBLIC_APP_URL=https://iwoot.vercel.app` (no trailing slash). If it is unset, the server falls back to the request host.
2. In ChatGPT, authentication for this app is **OAuth**.
3. Sign in with the same IWOOT Firebase account that owns the inventory, then allow access.
4. The resulting connector token is scoped. Inventory tools need the IWOOT user grant; write tools need write scope.

Claude / Cursor still use an `iwootmcp_…` Bearer token from the in-app MCP page. That path is separate from ChatGPT OAuth. See `docs/MCP.md`.

## Required connector configuration

| Setting | Value |
|---------|--------|
| Name | IWOOT (existing custom app) |
| Server URL | `https://iwoot.vercel.app/api/mcp` |
| Authentication | OAuth |
| Transport | Streamable HTTP |

Do not switch the existing app to “no authentication”.

## Refresh or reconnect

**Refresh is sufficient** when the server URL and OAuth grant are unchanged and only tools, descriptions, or schemas changed.

1. Deploy the new production build.
2. Open ChatGPT **Plugins** (or the legacy **Settings → Apps** custom-app page, depending on the account).
3. Open the existing IWOOT app.
4. Choose **Refresh** (wording can be Refresh tools / Refresh metadata).
5. Confirm the discovered tool list includes the names below.
6. Enable any new action that arrived switched off.
7. Start a **new** conversation. An already-open chat keeps the tool list it started with.

**Reconnect** (remove and add the app, or sign in again) is needed when:

- The MCP URL changed.
- OAuth issuer / `NEXT_PUBLIC_APP_URL` changed and ChatGPT still points at the old metadata.
- The previous grant was read-only and write tools are required.
- Refresh fails or the app still lists the old tool set after a new chat.

Workspace / Enterprise admins may need to refresh and republish the approved tool snapshot.

## New and Phase 2 tool names

Confirm these after refresh:

- `search_iwoot`
- `search_grocery_purchases`
- `prepare_image_upload`
- `finalize_media_upload`
- `add_product_image_from_url`
- `search_receipts`
- `get_receipt`
- `get_receipt_line_items`
- `audit_inventory_catalogue`
- `migration_dry_run`
- `list_product_images`
- `attach_product_image`
- `upload_receipt`
- `process_receipt`
- `list_grocery_transactions`
- `get_grocery_transaction`
- `import_grocery_receipt`
- `upload_receipt_attachment`
- `search_grocery_products`
- `upsert_grocery_product`
- `add_product_image_reference`
- `set_product_thumbnail`
- `fill_missing_grocery_images`
- `get_grocery_purchase_history`

The full catalogue is in `docs/IWOOT_MCP_CAPABILITIES.md` and `docs/MCP.md`. After the notes/tags deploy, the server version advertised at initialize is `0.7.0`. Until that deploy, production remains `0.6.1`.

## Tool discovery verification

After refresh, in a new chat with the IWOOT app selected:

1. Ask which IWOOT tools are available. The list should include `search_iwoot`, `create_note`, `list_tags`, `get_project_overview`, `search_grocery_purchases`, and `list_grocery_transactions`. Production currently advertises MCP `0.7.0` and 121 tools.
2. Ask: `Did I buy almonds on my last grocery trip?` The result should cite receipt `2105-51-773-5` and `Salling almonds 200 g`.
3. Ask for a read-only catalogue audit. The tool should return findings and must not write records.
4. Ask for the HomeEntertainment 2027 upgrade project overview. Confirm owned and wanted Beosound A5 records stay separate.

If those tools are missing, refresh again, then reconnect.

## File attachments

ChatGPT can pass a file object (`download_url`, `file_id`, optional `mime_type` and `file_name`) to `attach_product_image` and `upload_product_image`. The server fetches `download_url` and stores a durable copy.

After deploy, refresh the ChatGPT custom app and start a new conversation. Production `initialize` should advertise server `0.7.0`. ChatGPT itself still needs that refresh before the new names appear in a chat.

If a ChatGPT attachment does not reach the tool:

1. Use a direct HTTPS image file URL with `add_product_image_from_url`.
2. Or use `prepare_image_upload`, PUT the bytes from a client that can upload, then `finalize_media_upload`.

Do not assume every MCP client can send raw attachment bytes or perform a signed PUT.
