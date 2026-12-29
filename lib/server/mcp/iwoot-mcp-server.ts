import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import {
  LIVE_LISTING_PLATFORMS,
  createInventoryToolHandlers,
} from "@/lib/server/ai/inventory-tool-handlers"

const BUYING_STAGE_ENUM = [
  "researching",
  "shortlisted",
  "ready_to_buy",
  "ordered",
  "bought",
  "cancelled",
] as const

function textResult(data: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  }
}

function isErrorPayload(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "error" in data &&
    typeof (data as { error: unknown }).error === "string"
  )
}

function isOkFalse(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "ok" in data &&
    (data as { ok: unknown }).ok === false
  )
}

type McpScopes = { read?: boolean; write?: boolean }

/**
 * MCP tools for Claude / ChatGPT / Cursor — same handlers as Gemini chat.
 */
export function createIwootMcpServer(
  uid: string,
  scopes: McpScopes = { read: true, write: true }
): McpServer {
  const canWrite = scopes.write !== false
  const h = createInventoryToolHandlers(uid)
  const server = new McpServer({
    name: "iwoot",
    version: "0.7.0",
  })

  const OWNERSHIP_ENUM = [
    "researching",
    "shortlisted",
    "ordered",
    "dispatched",
    "delivered",
    "owned",
    "return_pending",
    "returned",
    "trade_in_pending",
    "traded_in",
    "sold",
    "archived",
  ] as const

  const RELATION_ENUM = [
    "accessory_for",
    "compatible_with",
    "part_of_bundle",
    "replacement_for",
    "replaced_by",
    "trade_in_for",
  ] as const

  const MEDIA_CATEGORY_ENUM = [
    "product_photo",
    "personal_photo",
    "packaging",
    "accessories",
    "serial_label",
    "receipt",
    "invoice",
    "warranty",
    "contract",
    "condition_evidence",
    "defect",
    "lifestyle",
    "ai_enhanced",
    "resale_photo",
    "other",
  ] as const

  const wrap = async (fn: () => Promise<unknown>) => {
    try {
      const data = await fn()
      return textResult(data, isErrorPayload(data) || isOkFalse(data))
    } catch (error) {
      return textResult(
        {
          ok: false,
          error: error instanceof Error ? error.message : "Tool failed",
        },
        true
      )
    }
  }

  const OPENAI_FILE_SCHEMA = z.object({
    download_url: z.string(),
    file_id: z.string(),
    mime_type: z.string().optional(),
    file_name: z.string().optional(),
  })

  server.registerTool(
    "list_inventory",
    {
      description: "List IWOOT want/have products for the authenticated user.",
      inputSchema: { type: z.enum(["all", "want", "have"]).default("all") },
    },
    async (args) => wrap(() => h.list_inventory(args))
  )

  server.registerTool(
    "get_product",
    {
      description: "Get one product by id (must belong to the user).",
      inputSchema: { productId: z.string() },
    },
    async (args) => wrap(() => h.get_product(args))
  )

  server.registerTool(
    "list_sell_compare_pages",
    {
      description: "List Firestore sell-compare pages.",
    },
    async () => wrap(() => h.list_sell_compare_pages())
  )

  server.registerTool(
    "get_sell_compare",
    {
      description: "Venue price rows for a sell-compare slug.",
      inputSchema: { slug: z.string() },
    },
    async (args) => wrap(() => h.get_sell_compare(args))
  )

  server.registerTool(
    "list_want_research",
    {
      description: "Overview of want baskets and want products.",
    },
    async () => wrap(() => h.list_want_research())
  )

  server.registerTool(
    "get_want_details",
    {
      description: "Full want product or basket research payload.",
      inputSchema: { query: z.string() },
    },
    async (args) => wrap(() => h.get_want_details(args))
  )

  server.registerTool(
    "list_brands",
    { description: "List brand profiles.", inputSchema: {} },
    async () => wrap(() => h.list_brands())
  )

  server.registerTool(
    "search_products",
    {
      description:
        "Search inventory by name/brand/model/SKU/category/order ref/ownership. Compact results.",
      inputSchema: {
        query: z.string().optional(),
        type: z.enum(["all", "want", "have"]).optional(),
        ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
        brand: z.string().optional(),
        category: z.string().optional(),
        includeArchived: z.boolean().optional(),
        limit: z.number().int().positive().max(100).optional(),
      },
    },
    async (args) => wrap(() => h.search_products(args))
  )

  server.registerTool(
    "audit_inventory",
    {
      description:
        "Audit inventory completeness: missing photos, thin/empty descriptions, wants that look owned, sold items with leftover photos. Returns suggested MCP tools per gap. Start inventory clean-up with this.",
      inputSchema: {
        type: z.enum(["all", "want", "have"]).optional(),
        includeArchived: z.boolean().optional(),
        limit: z.number().int().positive().max(200).optional(),
      },
    },
    async (args) => wrap(() => h.audit_inventory(args))
  )

  server.registerTool(
    "get_product_details",
    {
      description:
        "Full product details including media, documents, relationships. Set detailed=true for full payload.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        detailed: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.get_product_details(args))
  )

  server.registerTool(
    "get_related_products",
    {
      description: "List accessories/replacements/bundle links for a product.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.get_related_products(args))
  )

  server.registerTool(
    "list_product_media",
    {
      description: "List product images and documents with media metadata.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.list_product_media(args))
  )

  server.registerTool(
    "get_user_settings",
    { description: "Home currency and user settings. Default home currency is GBP." },
    async () => wrap(() => h.get_user_settings())
  )

  server.registerTool(
    "list_grocery_receipts",
    {
      description:
        "Weekly/bi-weekly shopping receipts with original currency, FX rate, and home-currency totals.",
    },
    async () => wrap(() => h.list_grocery_receipts())
  )

  server.registerTool(
    "list_grocery_transactions",
    {
      description:
        "List grocery transactions with totals, VAT, deposit, discount, payment method, and receipt image status.",
    },
    async () => wrap(() => h.list_grocery_transactions())
  )

  server.registerTool(
    "get_grocery_transaction",
    {
      description: "Get one grocery transaction with line items, thumbnails, and reconciliation.",
      inputSchema: { receiptId: z.string() },
    },
    async (args) => wrap(() => h.get_grocery_transaction(args))
  )

  server.registerTool(
    "search_grocery_products",
    {
      description:
        "Search the reusable grocery catalogue by English or local names, e.g. walnuts/valnødder or almonds/mandler.",
      inputSchema: { query: z.string().optional() },
    },
    async (args) => wrap(() => h.search_grocery_products(args))
  )

  server.registerTool(
    "get_grocery_price_history",
    {
      description:
        "Price history for a grocery item or category (e.g. milk) over last week, last month, or all time.",
      inputSchema: {
        query: z.string().optional(),
        category: z.string().optional(),
        period: z
          .enum(["all", "this_week", "last_week", "this_month", "last_month"])
          .optional(),
      },
    },
    async (args) => wrap(() => h.get_grocery_price_history(args))
  )

  server.registerTool(
    "grocery_spend_summary",
    { description: "Weekly and category grocery spend in the home currency." },
    async () => wrap(() => h.grocery_spend_summary())
  )

  server.registerTool(
    "ask_grocery_price",
    {
      description:
        "Answer a grocery price question from stored receipts, e.g. 'milk last month'. Facts come from history; do not invent prices.",
      inputSchema: { query: z.string() },
    },
    async (args) => wrap(() => h.ask_grocery_price(args))
  )

  server.registerTool(
    "list_store_visits",
    { description: "Central shop names with visit counts, last visit, and spend." },
    async () => wrap(() => h.list_store_visits())
  )

  server.registerTool(
    "search_iwoot",
    {
      description:
        "Unified search across I Have, I Want, groceries, receipts, notes, warranties, stores, brands, research, and listings. Grocery questions return grocery/receipt hits, not unrelated assets.",
      inputSchema: {
        query: z.string(),
        entityTypes: z
          .array(
            z.enum([
              "have",
              "want",
              "grocery",
              "receipt",
              "receipt_line",
              "store",
              "brand",
              "warranty",
              "research",
              "listing",
              "note",
              "tag",
              "specification",
              "purchase",
            ])
          )
          .optional(),
        limit: z.number().int().positive().max(100).optional(),
        offset: z.number().int().nonnegative().optional(),
      },
    },
    async (args) => wrap(() => h.search_iwoot(args))
  )

  server.registerTool(
    "list_receipts",
    {
      description: "List receipts with filters, pagination, and date range. Line items omitted; use get_receipt.",
      inputSchema: {
        kind: z.enum(["all", "inventory", "grocery", "household"]).optional(),
        query: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        limit: z.number().int().positive().max(100).optional(),
        offset: z.number().int().nonnegative().optional(),
      },
    },
    async (args) => wrap(() => h.list_receipts(args))
  )

  server.registerTool(
    "search_receipts",
    {
      description: "Search receipts by shop, number, notes, original till text, or English grocery names.",
      inputSchema: {
        query: z.string(),
        kind: z.enum(["all", "inventory", "grocery", "household"]).optional(),
      },
    },
    async (args) => wrap(() => h.search_receipts(args))
  )

  server.registerTool(
    "get_receipt",
    {
      description: "Get one receipt including extracted line items, original image URL, and reconciliation.",
      inputSchema: { receiptId: z.string() },
    },
    async (args) => wrap(() => h.get_receipt(args))
  )

  server.registerTool(
    "get_receipt_line_items",
    {
      description: "Extracted line items and reconciliation status for one receipt.",
      inputSchema: { receiptId: z.string() },
    },
    async (args) => wrap(() => h.get_receipt_line_items(args))
  )

  server.registerTool(
    "search_grocery_purchases",
    {
      description:
        "Search grocery purchases by English or original till names (almonds/Mandler, walnuts/valnødder, cashew/Cashewnødder, nuts). Historical purchases, not current pantry stock.",
      inputSchema: {
        query: z.string().optional(),
        category: z.string().optional(),
        period: z
          .enum(["all", "this_week", "last_week", "this_month", "last_month"])
          .optional(),
        storeName: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.search_grocery_purchases(args))
  )

  server.registerTool(
    "list_grocery_purchases",
    {
      description: "List grocery purchase lines, optionally filtered.",
      inputSchema: {
        query: z.string().optional(),
        category: z.string().optional(),
        period: z
          .enum(["all", "this_week", "last_week", "this_month", "last_month"])
          .optional(),
      },
    },
    async (args) => wrap(() => h.list_grocery_purchases(args))
  )

  server.registerTool(
    "get_grocery_purchase_history",
    {
      description: "Purchase history for a grocery item, including receipt references.",
      inputSchema: {
        query: z.string().optional(),
        category: z.string().optional(),
        period: z
          .enum(["all", "this_week", "last_week", "this_month", "last_month"])
          .optional(),
      },
    },
    async (args) => wrap(() => h.get_grocery_purchase_history(args))
  )

  server.registerTool(
    "get_grocery_receipt_items",
    {
      description: "Line items for a grocery receipt.",
      inputSchema: { receiptId: z.string() },
    },
    async (args) => wrap(() => h.get_grocery_receipt_items(args))
  )

  server.registerTool(
    "compare_grocery_prices",
    {
      description: "Compare historical grocery prices across shops for a query such as milk or almonds.",
      inputSchema: { query: z.string() },
    },
    async (args) => wrap(() => h.compare_grocery_prices(args))
  )

  server.registerTool(
    "get_grocery_spending",
    { description: "Grocery spend summary. Alias of grocery_spend_summary." },
    async () => wrap(() => h.get_grocery_spending())
  )

  server.registerTool(
    "audit_grocery_receipts",
    { description: "Audit grocery receipts for missing lines, reconciliation gaps, and unprocessed images." },
    async () => wrap(() => h.audit_grocery_receipts())
  )

  server.registerTool(
    "find_unprocessed_receipts",
    { description: "Receipts whose image was saved but line items are missing or still need review." },
    async () => wrap(() => h.find_unprocessed_receipts())
  )

  server.registerTool(
    "audit_inventory_catalogue",
    {
      description:
        "Dry-run catalogue audit: missing photos, external image URLs, document thumbnails, missing invoices/dates/warranties, unprocessed receipts. Does not write.",
      inputSchema: {
        includeArchived: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.audit_inventory_catalogue({ ...args, dryRun: true }))
  )

  server.registerTool(
    "find_missing_product_information",
    {
      description: "Dry-run list of products/receipts missing catalogue fields. Alias of audit_inventory_catalogue.",
      inputSchema: { includeArchived: z.boolean().optional() },
    },
    async (args) =>
      wrap(() => h.find_missing_product_information({ ...args, dryRun: true }))
  )

  server.registerTool(
    "audit_product_images",
    {
      description: "Audit product images: missing photos, external URLs, receipts used as thumbnails.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.audit_product_images(args))
  )

  server.registerTool(
    "migration_dry_run",
    {
      description:
        "Read-only migration report: external images, grocery search health, missing Sonos hints. Never writes.",
    },
    async () => wrap(() => h.migration_dry_run())
  )

  server.registerTool(
    "get_product_history",
    {
      description: "Product timeline: purchase date, created/updated, warranty, history events, notes.",
      inputSchema: { productId: z.string() },
    },
    async (args) => wrap(() => h.get_product_history(args))
  )

  server.registerTool(
    "parse_grocery_receipt",
    {
      description:
        "Read a shopping receipt photo and infer items, English names, prices, and home-currency conversions. Pass a direct imageUrl or base64. Then call upsert_grocery_receipt to save.",
      inputSchema: {
        imageUrl: z.string().url().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: OPENAI_FILE_SCHEMA.optional(),
      },
      _meta: { "openai/fileParams": ["file"] },
    },
    async (args) => wrap(() => h.parse_grocery_receipt(args))
  )

  server.registerTool(
    "list_product_images",
    {
      description: "List product images with metadata. Alias of list_product_media.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.list_product_images(args))
  )

  server.registerTool(
    "process_receipt",
    {
      description:
        "Extract grocery lines from a receipt image. Does not save. Unknown quantity/date stay unknown.",
      inputSchema: {
        imageUrl: z.string().url().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.process_receipt(args))
  )

  server.registerTool(
    "upload_receipt",
    {
      description:
        "Parse a receipt image into a draft. Does not persist until upsert_grocery_receipt. Saving an image alone is not processing.",
      inputSchema: {
        imageUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: OPENAI_FILE_SCHEMA.optional(),
      },
      _meta: { "openai/fileParams": ["file"] },
    },
    async (args) => wrap(() => h.upload_receipt(args))
  )

  server.registerTool(
    "list_notes",
    {
      description: "List structured notes for this user, optionally filtered by product or type.",
      inputSchema: {
        entityType: z.string().optional(),
        entityId: z.string().optional(),
        noteType: z.string().optional(),
        query: z.string().optional(),
        includeArchived: z.boolean().optional(),
        order: z.enum(["asc", "desc"]).optional(),
        limit: z.number().optional(),
        offset: z.number().optional(),
      },
    },
    async (args) => wrap(() => h.list_notes(args as never))
  )

  server.registerTool(
    "get_note",
    {
      description: "Get one structured note by id. Legacy notes use id legacy:{productId}.",
      inputSchema: { noteId: z.string() },
    },
    async (args) => wrap(() => h.get_note(args))
  )

  server.registerTool(
    "get_note_history",
    {
      description: "Revision history and before/after diffs for a structured note.",
      inputSchema: { noteId: z.string() },
    },
    async (args) => wrap(() => h.get_note_history(args))
  )

  server.registerTool(
    "search_notes",
    {
      description: "Search structured notes by title or Markdown body.",
      inputSchema: {
        query: z.string(),
        limit: z.number().optional(),
        offset: z.number().optional(),
      },
    },
    async (args) => wrap(() => h.search_notes(args))
  )

  server.registerTool(
    "list_tags",
    { description: "List this user's reusable project tags." },
    async () => wrap(() => h.list_tags())
  )

  server.registerTool(
    "search_by_tag",
    {
      description: "Find products, baskets and receipts assigned to a tag.",
      inputSchema: {
        tagId: z.string().optional(),
        slug: z.string().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.search_by_tag(args))
  )

  server.registerTool(
    "get_project_overview",
    {
      description:
        "Project dashboard for a tag: owned, planned, alternatives, budget without double-counting alternatives, watches and timeline.",
      inputSchema: {
        tagId: z.string().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.get_project_overview(args))
  )

  server.registerTool(
    "get_research_timeline",
    {
      description: "Chronological research notes and activity for a product or project tag.",
      inputSchema: {
        query: z.string().optional(),
        productId: z.string().optional(),
        tagId: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.get_research_timeline(args))
  )

  server.registerTool(
    "list_price_history",
    {
      description:
        "Price benchmarks split into currently available deals versus historical or out-of-stock offers.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.list_price_history(args))
  )

  server.registerTool(
    "list_price_watches",
    {
      description:
        "Price and restock watches. User-requested notifications are distinct from IWOOT-managed watches.",
      inputSchema: {
        productId: z.string().optional(),
        activeOnly: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.list_price_watches(args))
  )

  server.registerTool(
    "notes_migration_dry_run",
    {
      description:
        "Read-only preview of legacy notes, project-tag markers, and Sonos purchase-group audit. Does not write.",
    },
    async () => wrap(() => h.notes_migration_dry_run())
  )

  if (!canWrite) {
    return server
  }

  server.registerTool(
    "update_user_settings",
    {
      description: "Set the home currency used for grocery totals and conversions.",
      inputSchema: { homeCurrency: z.string() },
    },
    async (args) => wrap(() => h.update_user_settings(args))
  )

  server.registerTool(
    "upsert_grocery_receipt",
    {
      description:
        "Save a grocery or household shopping receipt. Prices are in originalCurrency; totals convert to the home currency.",
      inputSchema: {
        receiptNumber: z.string(),
        storeName: z.string(),
        receiptDate: z.string(),
        kind: z.enum(["grocery", "household"]).optional(),
        originalCurrency: z.string().optional(),
        totalOriginal: z.number().optional(),
        discountOriginal: z.number().optional(),
        vatOriginal: z.number().optional(),
        depositOriginal: z.number().optional(),
        paymentMethod: z.string().optional(),
        notes: z.string().optional(),
        items: z.array(
          z.object({
            name: z.string(),
            nameEn: z.string().optional(),
            category: z.string().optional(),
            quantity: z.number().optional(),
            originalPrice: z.number().optional(),
            discountedPrice: z.number(),
            lineTotal: z.number().optional(),
            brand: z.string().optional(),
          })
        ),
      },
    },
    async (args) => wrap(() => h.upsert_grocery_receipt(args))
  )

  server.registerTool(
    "import_grocery_receipt",
    {
      description:
        "Import a grocery receipt idempotently. Same shop and receipt number returns the existing transaction. Pass items or a receipt image. The original attachment is stored only when image bytes are received.",
      inputSchema: {
        receiptNumber: z.string().optional(),
        storeName: z.string().optional(),
        receiptDate: z.string().optional(),
        receiptTime: z.string().optional(),
        kind: z.enum(["grocery", "household"]).optional(),
        originalCurrency: z.string().optional(),
        totalOriginal: z.number().optional(),
        discountOriginal: z.number().optional(),
        vatOriginal: z.number().optional(),
        depositOriginal: z.number().optional(),
        paymentMethod: z.string().optional(),
        notes: z.string().optional(),
        items: z
          .array(
            z.object({
              name: z.string(),
              nameEn: z.string().optional(),
              category: z.string().optional(),
              quantity: z.number().optional(),
              originalPrice: z.number().optional(),
              discountedPrice: z.number(),
              lineTotal: z.number().optional(),
              brand: z.string().optional(),
              barcode: z.string().optional(),
              packSize: z.number().optional(),
              unit: z.string().optional(),
            })
          )
          .optional(),
        imageUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: OPENAI_FILE_SCHEMA.optional(),
        identify: z.boolean().optional(),
      },
      _meta: { "openai/fileParams": ["file"] },
    },
    async (args) => wrap(() => h.import_grocery_receipt(args))
  )

  server.registerTool(
    "upload_receipt_attachment",
    {
      description:
        "Store the original receipt image and link it to an existing grocery transaction. Does not mark the attachment uploaded until the bytes are stored.",
      inputSchema: {
        receiptId: z.string(),
        imageUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: OPENAI_FILE_SCHEMA.optional(),
      },
      _meta: { "openai/fileParams": ["file"] },
    },
    async (args) => wrap(() => h.upload_receipt_attachment(args))
  )

  server.registerTool(
    "upsert_grocery_product",
    {
      description:
        "Create or update a reusable grocery catalogue product. Images are stored separately from transactions.",
      inputSchema: {
        name: z.string(),
        key: z.string().optional(),
        nameEn: z.string().optional(),
        brand: z.string().optional(),
        barcode: z.string().optional(),
        packSize: z.number().optional(),
        unit: z.string().optional(),
        category: z.string().optional(),
        aliases: z.array(z.string()).optional(),
      },
    },
    async (args) => wrap(() => h.upsert_grocery_product(args))
  )

  server.registerTool(
    "add_product_image_reference",
    {
      description:
        "Attach a grocery product image. Set matchType to exact for a confirmed manufacturer/retailer pack, or representative when packaging is unconfirmed.",
      inputSchema: {
        productId: z.string(),
        imageUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: OPENAI_FILE_SCHEMA.optional(),
        source: z.string().optional(),
        sourceUrl: z.string().optional(),
        matchType: z.enum(["exact", "representative"]).optional(),
        confidence: z.number().optional(),
        verificationStatus: z.enum(["unverified", "representative", "verified"]).optional(),
        setPrimary: z.boolean().optional(),
      },
      _meta: { "openai/fileParams": ["file"] },
    },
    async (args) => wrap(() => h.add_product_image_reference(args))
  )

  server.registerTool(
    "set_product_thumbnail",
    {
      description: "Set the reusable grocery product thumbnail.",
      inputSchema: {
        productId: z.string(),
        thumbnailUrl: z.string().optional(),
        imageReferenceId: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.set_product_thumbnail(args))
  )

  server.registerTool(
    "fill_missing_grocery_images",
    {
      description:
        "Backfill missing grocery catalogue images and receipt thumbnails. Exact matches require a barcode; otherwise images are labelled representative.",
      inputSchema: {
        limit: z.number().optional(),
        productId: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.fill_missing_grocery_images(args))
  )

  server.registerTool(
    "draft_listing",
    {
      description: "Draft marketplace listing title/body from a have product.",
      inputSchema: {
        query: z.string(),
        platform: z.enum(LIVE_LISTING_PLATFORMS).default("Gumtree"),
      },
    },
    async (args) => wrap(() => h.draft_listing(args))
  )

  server.registerTool(
    "record_live_listing",
    {
      description: "Record a live Gumtree/Shpock/etc. ad URL and asking price.",
      inputSchema: {
        query: z.string(),
        platform: z.enum(LIVE_LISTING_PLATFORMS),
        url: z.string().url(),
        priceGbp: z.number().nonnegative(),
        sellCompareSlug: z.string().optional(),
        location: z.string().optional(),
        notes: z.string().optional(),
        setWebsite: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.record_live_listing(args))
  )

  server.registerTool(
    "update_listing_status",
    {
      description: "Set listingStatus: not_listed | selling | sold.",
      inputSchema: {
        query: z.string(),
        listingStatus: z.enum(["not_listed", "selling", "sold"]),
        soldWhere: z.string().optional(),
        soldAt: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.update_listing_status(args))
  )

  server.registerTool(
    "upsert_want_basket",
    {
      description: "Create/update a multi-item want shopping plan.",
      inputSchema: {
        basketId: z.string().optional(),
        title: z.string(),
        blurb: z.string().optional(),
        buyingStage: z.enum(BUYING_STAGE_ENUM).optional(),
        targetTotalGbp: z.number().nullable().optional(),
        currencyNote: z.string().optional(),
        researchSummary: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.upsert_want_basket(args))
  )

  server.registerTool(
    "upsert_want_product",
    {
      description:
        "Create/update an I-want product. Always include description when known. Auto-creates/links Brand. Pass imageUrls as direct image files (not gallery pages).",
      inputSchema: {
        productId: z.string().optional(),
        name: z.string(),
        brand: z.string(),
        website: z.string().url(),
        originalPrice: z.number().positive(),
        targetPrice: z.number().positive().optional(),
        currentPrice: z.number().positive().optional(),
        model: z.string().optional(),
        sku: z.string().optional(),
        color: z.string().optional(),
        size: z.string().optional(),
        category: z.string().optional(),
        notes: z.string().optional(),
        description: z.string().optional(),
        researchSummary: z.string().optional(),
        buyingStage: z.enum(BUYING_STAGE_ENUM).optional(),
        wantBasketId: z.string().nullable().optional(),
        brandId: z.string().nullable().optional(),
        ensureBrand: z.boolean().optional(),
        brandWebsite: z.string().url().optional(),
        specifications: z.record(z.string(), z.string()).optional(),
        imageUrls: z.array(z.string()).optional(),
      },
    },
    async (args) => wrap(() => h.upsert_want_product(args))
  )

  const haveOptionalFields = {
    originalPrice: z.number().positive().optional(),
    date: z.string().optional(),
    model: z.string().optional(),
    sku: z.string().optional(),
    color: z.string().optional(),
    size: z.string().optional(),
    category: z.string().optional(),
    condition: z.string().optional(),
    notes: z.string().optional(),
    description: z.string().optional(),
    purchaseLocation: z.string().optional(),
    storeId: z.string().nullable().optional(),
    brandId: z.string().nullable().optional(),
    ensureBrand: z.boolean().optional(),
    brandWebsite: z.string().url().optional(),
    warrantyExpiry: z.string().optional(),
    serialNumber: z.string().optional(),
    listingStatus: z.enum(["not_listed", "selling", "sold"]).optional(),
    listingPlatforms: z.array(z.string()).optional(),
    disposition: z
      .enum(["kept", "selling", "sold", "gifted", "recycled"])
      .optional(),
    soldAt: z.string().optional(),
    soldWhere: z.string().optional(),
    specifications: z.record(z.string(), z.string()).optional(),
    imageUrls: z.array(z.string()).optional(),
    ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
    orderReference: z.string().optional(),
    purchaseUrl: z.string().url().optional(),
    retailer: z.string().optional(),
    tags: z.array(z.string()).optional(),
    rejectDuplicate: z.boolean().optional(),
  }

  server.registerTool(
    "create_have_product",
    {
      description:
        "Create an owned (I have) product directly — no want record required. Omit optional fields rather than inventing values. For unverified handset prices (e.g. mobile contract), set priceBoughtUnknown:true and omit priceBought.",
      inputSchema: {
        name: z.string(),
        brand: z.string(),
        website: z.string().url(),
        priceBought: z.number().nonnegative().optional(),
        priceBoughtUnknown: z.boolean().optional(),
        ...haveOptionalFields,
      },
    },
    async (args) => wrap(() => h.create_have_product(args))
  )

  server.registerTool(
    "update_have_product",
    {
      description:
        "Partial update of an owned product. Pass productId or matchQuery. Only provided fields change.",
      inputSchema: {
        productId: z.string().optional(),
        matchQuery: z.string().optional(),
        name: z.string().optional(),
        brand: z.string().optional(),
        website: z.string().url().optional(),
        priceBought: z.number().positive().optional(),
        ...haveOptionalFields,
      },
    },
    async (args) => wrap(() => h.update_have_product(args))
  )

  server.registerTool(
    "upsert_have_product",
    {
      description:
        "Create or update an owned product (idempotent via productId / matchQuery / duplicate detection).",
      inputSchema: {
        productId: z.string().optional(),
        matchQuery: z.string().optional(),
        name: z.string().optional(),
        brand: z.string().optional(),
        website: z.string().url().optional(),
        priceBought: z.number().positive().optional(),
        ...haveOptionalFields,
      },
    },
    async (args) => wrap(() => h.upsert_have_product(args))
  )

  server.registerTool(
    "upsert_brand",
    {
      description: "Create or update a brand profile (e.g. Apple).",
      inputSchema: {
        brandId: z.string().optional(),
        name: z.string(),
        website: z.string().url().optional(),
        notes: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.upsert_brand(args))
  )

  server.registerTool(
    "attach_brand_to_product",
    {
      description: "Link brandId or brandName to a product (creates brand if needed).",
      inputSchema: {
        query: z.string(),
        brandId: z.string().optional(),
        brandName: z.string().optional(),
        createIfMissing: z.boolean().optional(),
        website: z.string().url().optional(),
      },
    },
    async (args) => wrap(() => h.attach_brand_to_product(args))
  )

  server.registerTool(
    "attach_product_images",
    {
      description:
        "Store product photos from direct image URLs (https image file or data:image). Gallery HTML pages will fail — extract each photo URL first. Prefer upload_product_image for category/visibility.",
      inputSchema: {
        query: z.string(),
        imageUrls: z.array(z.string()).min(1),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        visibility: z.enum(["private", "public"]).optional(),
        setPrimary: z.boolean().optional(),
        source: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.attach_product_images(args))
  )

  server.registerTool(
    "update_product",
    {
      description:
        "Partial update any product (want or have): description, notes, model, color, prices, ownershipStatus, etc. Omitted fields are unchanged. Use this to fix wrong/mismatched descriptions from email facts. Never invent prices.",
      inputSchema: {
        productId: z.string().optional(),
        matchQuery: z.string().optional(),
        name: z.string().optional(),
        brand: z.string().optional(),
        website: z.string().url().optional(),
        priceBought: z.number().positive().optional(),
        originalPrice: z.number().positive().optional(),
        date: z.string().optional(),
        model: z.string().optional(),
        sku: z.string().optional(),
        color: z.string().optional(),
        category: z.string().optional(),
        condition: z.string().optional(),
        notes: z.string().optional(),
        description: z.string().optional(),
        purchaseLocation: z.string().optional(),
        serialNumber: z.string().optional(),
        ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
        orderReference: z.string().optional(),
        purchaseUrl: z.string().url().optional(),
        retailer: z.string().optional(),
        tags: z.array(z.string()).optional(),
        clearFields: z.array(z.string()).optional(),
      },
    },
    async (args) => wrap(() => h.update_product(args))
  )

  server.registerTool(
    "upsert_product",
    {
      description:
        "Create or update a have product via productId/matchQuery (alias of upsert_have_product).",
      inputSchema: {
        productId: z.string().optional(),
        matchQuery: z.string().optional(),
        type: z.enum(["have", "want"]).optional(),
        name: z.string().optional(),
        brand: z.string().optional(),
        website: z.string().url().optional(),
        priceBought: z.number().positive().optional(),
        originalPrice: z.number().positive().optional(),
        date: z.string().optional(),
        model: z.string().optional(),
        sku: z.string().optional(),
        color: z.string().optional(),
        category: z.string().optional(),
        condition: z.string().optional(),
        notes: z.string().optional(),
        description: z.string().optional(),
        purchaseLocation: z.string().optional(),
        serialNumber: z.string().optional(),
        rejectDuplicate: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.upsert_product(args))
  )

  server.registerTool(
    "archive_product",
    {
      description: "Soft-archive (or unarchive) a product.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        archived: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.archive_product(args))
  )

  server.registerTool(
    "link_products",
    {
      description:
        "Link products (accessory_for, compatible_with, part_of_bundle, replacement_for, replaced_by, trade_in_for).",
      inputSchema: {
        fromProductId: z.string(),
        toProductId: z.string(),
        relation: z.enum(RELATION_ENUM),
        notes: z.string().optional(),
        bidirectional: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.link_products(args))
  )

  server.registerTool(
    "upload_product_image",
    {
      description:
        "Attach product photos from direct https image file URLs (jpg/png/webp/heic), data:image URLs, base64, or a ChatGPT file object. Find official/product images on the web first, then pass the image file URL here — not retailer HTML gallery pages. Private by default.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrl: z.string().optional(),
        imageUrls: z.array(z.string()).optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: OPENAI_FILE_SCHEMA.optional(),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        visibility: z.enum(["private", "public"]).optional(),
        setPrimary: z.boolean().optional(),
        source: z.string().optional(),
      },
      _meta: { "openai/fileParams": ["file"] },
    },
    async (args) => wrap(() => h.upload_product_image(args))
  )

  server.registerTool(
    "replace_product_images",
    {
      description:
        "Clear existing product photos (default) and attach new direct image URLs. Use when photos are wrong/outdated (e.g. traded-in unit) or to refill empty galleries from internet product shots.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrls: z.array(z.string()).min(1),
        clearExisting: z.boolean().optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        tags: z.array(z.string()).optional(),
        source: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.replace_product_images(args))
  )

  server.registerTool(
    "upload_product_document",
    {
      description:
        "Attach receipt/invoice/warranty/contract PDF or image (always private).",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        fileUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        fileName: z.string().optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        source: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.upload_product_document(args))
  )

  server.registerTool(
    "update_product_media",
    {
      description: "Update media metadata (description, tags, category, visibility).",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        visibility: z.enum(["private", "public"]).optional(),
      },
    },
    async (args) => wrap(() => h.update_product_media(args))
  )

  server.registerTool(
    "set_primary_product_image",
    {
      description: "Mark one product image as primary.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
      },
    },
    async (args) => wrap(() => h.set_primary_product_image(args))
  )

  server.registerTool(
    "remove_product_media",
    {
      description: "Remove an image/document from a product (deletes Storage object by default).",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
        deleteStorageObject: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.remove_product_media(args))
  )

  server.registerTool(
    "create_media_upload_session",
    {
      description:
        "Start signed-upload workflow when client cannot send binary via MCP. Returns uploadUrl for PUT, then call finalize_media_upload.",
      inputSchema: {
        productId: z.string(),
        fileName: z.string(),
        contentType: z.string(),
        kind: z.enum(["image", "document"]).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
      },
    },
    async (args) => wrap(() => h.create_media_upload_session(args))
  )

  server.registerTool(
    "finalize_media_upload",
    {
      description:
        "After PUT to signed uploadUrl, associate the Storage object with the product.",
      inputSchema: {
        uploadSessionId: z.string(),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
        setPrimary: z.boolean().optional(),
        asDocument: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.finalize_media_upload(args))
  )

  server.registerTool(
    "add_research_visit",
    {
      description: "Log a store visit or online check.",
      inputSchema: {
        query: z.string(),
        target: z.enum(["product", "basket"]).optional(),
        place: z.string(),
        kind: z
          .enum([
            "visited_store",
            "checked_online",
            "tried_on",
            "spoke_to_staff",
            "other",
          ])
          .optional(),
        checkedAt: z.string().optional(),
        whatFound: z.string(),
        url: z.string().url().optional(),
        priceLocal: z.number().optional(),
        currency: z.string().optional(),
        notes: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.add_research_visit(args))
  )

  server.registerTool(
    "add_price_benchmark",
    {
      description: "Add a UK/US price benchmark.",
      inputSchema: {
        query: z.string(),
        target: z.enum(["product", "basket"]).optional(),
        itemLabel: z.string(),
        venue: z.string(),
        priceGbp: z.number().nullable().optional(),
        priceLocal: z.number().nullable().optional(),
        currency: z.string().optional(),
        url: z.string().url().optional(),
        specification: z.string().optional(),
        notes: z.string().optional(),
        lastCheckedIso: z.string().optional(),
        retailer: z.string().optional(),
        sku: z.string().optional(),
        variant: z.string().optional(),
        shipping: z.number().nullable().optional(),
        discountCode: z.string().optional(),
        cashback: z.number().nullable().optional(),
        finalVerifiedPrice: z.number().nullable().optional(),
        stockStatus: z.enum(["in_stock", "out_of_stock", "unknown", "preorder"]).optional(),
        condition: z.enum(["brand_new", "open_box", "refurbished", "used", "unverified"]).optional(),
        warranty: z.string().optional(),
        offerExpiry: z.string().optional(),
        source: z.string().optional(),
        verificationStatus: z.enum(["verified", "unverified", "historical", "conditional"]).optional(),
        historical: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.add_price_benchmark(args))
  )

  server.registerTool(
    "add_research_link",
    {
      description: "Attach a research URL.",
      inputSchema: {
        query: z.string(),
        target: z.enum(["product", "basket"]).optional(),
        label: z.string(),
        url: z.string().url(),
        notes: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.add_research_link(args))
  )

  server.registerTool(
    "set_buying_plan_steps",
    {
      description: "Replace buying-plan checklist.",
      inputSchema: {
        query: z.string(),
        target: z.enum(["product", "basket"]).optional(),
        steps: z.array(
          z.object({
            title: z.string(),
            detail: z.string().optional(),
            done: z.boolean().optional(),
            links: z
              .array(z.object({ label: z.string(), url: z.string().url() }))
              .optional(),
          })
        ),
      },
    },
    async (args) => wrap(() => h.set_buying_plan_steps(args))
  )

  server.registerTool(
    "update_buying_stage",
    {
      description: "Set buyingStage on a want product or basket.",
      inputSchema: {
        query: z.string(),
        target: z.enum(["product", "basket"]).optional(),
        buyingStage: z.enum(BUYING_STAGE_ENUM),
      },
    },
    async (args) => wrap(() => h.update_buying_stage(args))
  )

  server.registerTool(
    "convert_want_to_have",
    {
      description:
        "Convert a want product to owned (have). Use when an item was filed as want but is already owned (e.g. Samsung TV). Pass priceBought when known, or priceBoughtUnknown:true if no receipt/price. Optionally set description.",
      inputSchema: {
        query: z.string(),
        priceBought: z.number().positive().optional(),
        priceBoughtUnknown: z.boolean().optional(),
        purchaseLocation: z.string().optional(),
        storeId: z.string().optional(),
        notes: z.string().optional(),
        ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
        description: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.convert_want_to_have(args))
  )

  server.registerTool(
    "update_have_disposition",
    {
      description: "kept | selling | sold | gifted | recycled.",
      inputSchema: {
        query: z.string(),
        disposition: z.enum(["kept", "selling", "sold", "gifted", "recycled"]),
        soldWhere: z.string().optional(),
        soldAt: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.update_have_disposition(args))
  )

  server.registerTool(
    "append_product_notes",
    {
      description: "Append notes to a want or have product.",
      inputSchema: {
        query: z.string(),
        notes: z.string(),
        type: z.enum(["want", "have", "all"]).optional(),
      },
    },
    async (args) => wrap(() => h.append_product_notes(args))
  )

  server.registerTool(
    "prepare_image_upload",
    {
      description:
        "Alias of create_media_upload_session. Use when the MCP client cannot send image bytes. Returns a signed PUT URL.",
      inputSchema: {
        productId: z.string(),
        fileName: z.string(),
        contentType: z.string(),
        kind: z.enum(["image", "document"]).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
      },
    },
    async (args) => wrap(() => h.prepare_image_upload(args))
  )

  server.registerTool(
    "attach_product_image",
    {
      description:
        "Attach a product image from a direct https URL, data URL, base64, or a ChatGPT file object. Alias of upload_product_image. Repeating the same file is idempotent.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrl: z.string().optional(),
        imageUrls: z.array(z.string()).optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: OPENAI_FILE_SCHEMA.optional(),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        visibility: z.enum(["private", "public"]).optional(),
        setPrimary: z.boolean().optional(),
        source: z.string().optional(),
      },
      _meta: { "openai/fileParams": ["file"] },
    },
    async (args) => wrap(() => h.attach_product_image(args))
  )

  server.registerTool(
    "add_product_image_from_url",
    {
      description:
        "Download a manufacturer/retailer image URL into Storage after SSRF checks. Keeps the original source URL.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrl: z.string(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        setPrimary: z.boolean().optional(),
        tags: z.array(z.string()).optional(),
      },
    },
    async (args) => wrap(() => h.add_product_image_from_url(args))
  )

  server.registerTool(
    "update_image_metadata",
    {
      description: "Update image tags, category, description, or visibility.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        visibility: z.enum(["private", "public"]).optional(),
      },
    },
    async (args) => wrap(() => h.update_image_metadata(args))
  )

  server.registerTool(
    "reorder_product_images",
    {
      description: "Reorder product images by mediaId list. Does not delete omitted images; they stay at the end.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaIds: z.array(z.string()).min(1),
      },
    },
    async (args) => wrap(() => h.reorder_product_images(args))
  )

  server.registerTool(
    "remove_product_image",
    {
      description: "Remove a product image. Alias of remove_product_media.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
        deleteStorageObject: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.remove_product_image(args))
  )

  server.registerTool(
    "attach_product_document",
    {
      description: "Attach a private receipt/invoice/warranty document. Alias of upload_product_document.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        fileUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        fileName: z.string().optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        source: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.attach_product_document(args))
  )

  server.registerTool(
    "cache_external_product_images",
    {
      description:
        "Propose or apply durable caching of hotlinked product images. dryRun defaults to true.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        dryRun: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.cache_external_product_images(args))
  )

  server.registerTool(
    "prepare_document_upload",
    {
      description: "Signed upload session for a receipt/invoice when the client cannot send bytes.",
      inputSchema: {
        productId: z.string(),
        fileName: z.string(),
        contentType: z.string(),
        kind: z.enum(["image", "document"]).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
      },
    },
    async (args) => wrap(() => h.prepare_document_upload(args))
  )

  server.registerTool(
    "reconcile_receipt",
    {
      description: "Compare extracted line totals with the printed receipt total and store the reconciliation.",
      inputSchema: { receiptId: z.string() },
    },
    async (args) => wrap(() => h.reconcile_receipt(args))
  )

  server.registerTool(
    "reprocess_receipt",
    {
      description:
        "Re-normalise an existing receipt without creating a duplicate. dryRun defaults to true.",
      inputSchema: {
        receiptId: z.string(),
        dryRun: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.reprocess_receipt(args))
  )

  server.registerTool(
    "link_receipt_to_product",
    {
      description: "Link an existing receipt to an owned product.",
      inputSchema: { receiptId: z.string(), productId: z.string() },
    },
    async (args) => wrap(() => h.link_receipt_to_product(args))
  )

  server.registerTool(
    "upsert_grocery_purchase",
    {
      description: "Save a grocery receipt. Alias of upsert_grocery_receipt. Same shop+number is idempotent.",
      inputSchema: {
        receiptNumber: z.string(),
        storeName: z.string(),
        receiptDate: z.string(),
        kind: z.enum(["grocery", "household"]).optional(),
        originalCurrency: z.string().optional(),
        totalOriginal: z.number().optional(),
        notes: z.string().optional(),
        items: z.array(
          z.object({
            name: z.string(),
            nameEn: z.string().optional(),
            category: z.string().optional(),
            quantity: z.number().optional(),
            originalPrice: z.number().optional(),
            discountedPrice: z.number(),
          })
        ),
      },
    },
    async (args) => wrap(() => h.upsert_grocery_purchase(args))
  )

  server.registerTool(
    "update_receipt_line",
    {
      description: "Correct one extracted receipt line without re-entering the whole receipt.",
      inputSchema: {
        receiptId: z.string(),
        itemId: z.string(),
        name: z.string().optional(),
        nameEn: z.string().optional(),
        quantity: z.number().optional(),
        discountedPrice: z.number().optional(),
        category: z.string().optional(),
        reconciliationStatus: z
          .enum([
            "extracted",
            "linked",
            "created",
            "discount",
            "needs_review",
            "excluded",
          ])
          .optional(),
      },
    },
    async (args) => wrap(() => h.update_receipt_line(args))
  )

  server.registerTool(
    "enrich_product",
    {
      description: "Partial product update for enrichment. Does not replace a model with a newer generation.",
      inputSchema: {
        productId: z.string().optional(),
        matchQuery: z.string().optional(),
        description: z.string().optional(),
        model: z.string().optional(),
        sku: z.string().optional(),
        notes: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.enrich_product(args))
  )

  server.registerTool(
    "update_product_purchase_details",
    {
      description:
        "Set purchase date, location, invoice group, allocated cost, trade-in, and warranty. Unknown dates stay unknown.",
      inputSchema: {
        productId: z.string(),
        date: z.string().optional(),
        dateUnknown: z.boolean().optional(),
        purchaseLocation: z.string().optional(),
        receiptId: z.string().optional(),
        purchaseGroupId: z.string().optional(),
        allocatedCost: z.number().optional(),
        purchaseGroupTotal: z.number().optional(),
        tradeInCredit: z.number().optional(),
        warrantyExpiry: z.string().optional(),
        warrantyRegistered: z.boolean().optional(),
        warrantyReminderDate: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.update_product_purchase_details(args))
  )

  server.registerTool(
    "append_product_history",
    {
      description: "Append an auditable product history event. Research is not a sale.",
      inputSchema: {
        productId: z.string(),
        type: z.enum([
          "researched",
          "price_checked",
          "purchased",
          "invoice_attached",
          "delivered",
          "setup_completed",
          "warranty_registered",
          "maintenance",
          "listed_for_sale",
          "offer_received",
          "sold",
          "traded_in",
          "returned",
          "note",
          "ai_extracted",
        ]),
        summary: z.string(),
        source: z.string().optional(),
        evidenceKind: z
          .enum(["fact", "user_note", "research", "recommendation", "ai_extracted"])
          .optional(),
        at: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.append_product_history(args))
  )

  server.registerTool(
    "create_note",
    {
      description: "Create a structured Markdown note on a product, basket, receipt or project.",
      inputSchema: {
        title: z.string(),
        bodyMarkdown: z.string(),
        entityType: z.enum(["product", "want_basket", "receipt", "purchase_group", "research", "project"]),
        entityId: z.string(),
        noteType: z.string().optional(),
        eventDate: z.string().nullable().optional(),
        eventDateUnknown: z.boolean().optional(),
        sourceType: z.enum(["user", "chatgpt", "mcp", "gemini", "migration", "unknown"]).optional(),
        sourceLinks: z.array(z.string()).optional(),
        attachmentIds: z.array(z.string()).optional(),
        tagIds: z.array(z.string()).optional(),
        pinned: z.boolean().optional(),
      },
    },
    async (args) => wrap(() => h.create_note({ ...args, sourceType: args.sourceType || "mcp" } as never))
  )

  server.registerTool(
    "update_note",
    {
      description: "Edit a structured note. Previous content is kept as a revision.",
      inputSchema: {
        noteId: z.string(),
        title: z.string().optional(),
        bodyMarkdown: z.string().optional(),
        noteType: z.string().optional(),
        eventDate: z.string().nullable().optional(),
        pinned: z.boolean().optional(),
        archived: z.boolean().optional(),
        tagIds: z.array(z.string()).optional(),
        attachmentIds: z.array(z.string()).optional(),
      },
    },
    async (args) => wrap(() => h.update_note({ ...args, sourceType: "mcp" } as never))
  )

  server.registerTool(
    "restore_note_revision",
    {
      description: "Restore a previous note revision. The current content is snapshotted first.",
      inputSchema: {
        noteId: z.string(),
        revisionNumber: z.number().int().positive(),
      },
    },
    async (args) => wrap(() => h.restore_note_revision(args))
  )

  server.registerTool(
    "create_tag",
    {
      description: "Create a reusable user-scoped tag. Existing slugs are reused.",
      inputSchema: {
        displayName: z.string(),
        colour: z.string().optional(),
        description: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.create_tag(args))
  )

  server.registerTool(
    "rename_tag",
    {
      description: "Rename a tag or update its colour/description.",
      inputSchema: {
        tagId: z.string(),
        displayName: z.string().optional(),
        colour: z.string().optional(),
        description: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.rename_tag(args))
  )

  server.registerTool(
    "merge_tags",
    {
      description: "Merge one tag into another and reassign products, baskets and receipts.",
      inputSchema: {
        sourceTagId: z.string(),
        targetTagId: z.string(),
      },
    },
    async (args) => wrap(() => h.merge_tags(args))
  )

  server.registerTool(
    "assign_tag",
    {
      description: "Assign a tag to a product, basket, note, research item, purchase group or receipt.",
      inputSchema: {
        tagId: z.string(),
        targetType: z.enum(["product", "want_basket", "note", "research", "purchase_group", "receipt"]),
        targetId: z.string(),
      },
    },
    async (args) => wrap(() => h.assign_tag(args))
  )

  server.registerTool(
    "remove_tag",
    {
      description: "Remove a tag assignment without deleting the tag.",
      inputSchema: {
        tagId: z.string(),
        targetType: z.enum(["product", "want_basket", "note", "research", "purchase_group", "receipt"]),
        targetId: z.string(),
      },
    },
    async (args) => wrap(() => h.remove_tag(args))
  )

  server.registerTool(
    "record_stock_status",
    {
      description: "Record stock status on a price benchmark. Out-of-stock offers are not current deals.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        benchmarkId: z.string().optional(),
        stockStatus: z.enum(["in_stock", "out_of_stock", "unknown", "preorder"]),
        verificationStatus: z.enum(["verified", "unverified", "historical", "conditional"]).optional(),
        historical: z.boolean().optional(),
        lastCheckedIso: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.record_stock_status(args))
  )

  server.registerTool(
    "create_price_watch",
    {
      description:
        "Create a price or restock watch. kind=user_requested means the user asked a retailer; IWOOT is not automatically watching unless kind=iwoot_managed.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        retailer: z.string().optional(),
        url: z.string().optional(),
        targetPrice: z.number().optional(),
        currency: z.string().optional(),
        followUpDate: z.string().optional(),
        restockNotificationRequested: z.boolean().optional(),
        kind: z.enum(["user_requested", "iwoot_managed"]).optional(),
        notes: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.create_price_watch(args))
  )

  server.registerTool(
    "reuse_catalogue_product_image",
    {
      description:
        "Reuse a catalogue photo on a second wanted unit. Does not copy serial number or condition.",
      inputSchema: {
        targetProductId: z.string(),
        sourceProductId: z.string(),
      },
    },
    async (args) => wrap(() => h.reuse_catalogue_product_image(args))
  )

  return server
}
