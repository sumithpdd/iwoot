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
    version: "0.3.0",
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
    "packaging",
    "serial_label",
    "receipt",
    "invoice",
    "warranty",
    "contract",
    "condition_evidence",
    "resale_photo",
    "other",
  ] as const

  const wrap = async (fn: () => Promise<unknown>) => {
    const data = await fn()
    return textResult(data, isErrorPayload(data) || isOkFalse(data))
  }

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
    "parse_grocery_receipt",
    {
      description:
        "Read a shopping receipt photo and infer items, English names, prices, and home-currency conversions. Pass a direct imageUrl or base64. Then call upsert_grocery_receipt to save.",
      inputSchema: {
        imageUrl: z.string().url().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
      },
    },
    async (args) => wrap(() => h.parse_grocery_receipt(args))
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
    async (args) => wrap(() => h.upsert_grocery_receipt(args))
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
        "Attach product photos from direct https image file URLs (jpg/png/webp), data:image URLs, or base64. Find official/product images on the web first, then pass the image file URL here — not retailer HTML gallery pages. Private by default.",
      inputSchema: {
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrl: z.string().optional(),
        imageUrls: z.array(z.string()).optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        visibility: z.enum(["private", "public"]).optional(),
        setPrimary: z.boolean().optional(),
        source: z.string().optional(),
      },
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

  return server
}
