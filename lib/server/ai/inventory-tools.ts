import { tool } from "ai"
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

/** Gemini chat tools — thin Zod/AI SDK wrappers over shared handlers. */
export function buildInventoryChatTools(uid: string) {
  const h = createInventoryToolHandlers(uid)

  return {
    list_inventory: tool({
      description:
        "List the signed-in user’s saved want/have products from Firestore. Use before answering ownership or resale questions.",
      inputSchema: z.object({
        type: z.enum(["all", "want", "have"]).default("all"),
      }),
      execute: async (args) => h.list_inventory(args),
    }),

    get_product: tool({
      description: "Fetch one product by Firestore document id (must belong to the user).",
      inputSchema: z.object({ productId: z.string() }),
      execute: async (args) => h.get_product(args),
    }),

    search_products: tool({
      description:
        "Search inventory by name/brand/model/SKU/category/order ref/ownership status.",
      inputSchema: z.object({
        query: z.string().optional(),
        type: z.enum(["all", "want", "have"]).optional(),
        ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
        brand: z.string().optional(),
        category: z.string().optional(),
        includeArchived: z.boolean().optional(),
        limit: z.number().int().positive().max(100).optional(),
      }),
      execute: async (args) => h.search_products(args),
    }),

    audit_inventory: tool({
      description:
        "Audit missing photos/descriptions and want-vs-have issues. Start inventory clean-up here.",
      inputSchema: z.object({
        type: z.enum(["all", "want", "have"]).optional(),
        includeArchived: z.boolean().optional(),
        limit: z.number().int().positive().max(200).optional(),
      }),
      execute: async (args) => h.audit_inventory(args),
    }),

    get_product_details: tool({
      description:
        "Complete product info including media/documents/relationships. detailed=true for full payload.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        detailed: z.boolean().optional(),
      }),
      execute: async (args) => h.get_product_details(args),
    }),

    get_related_products: tool({
      description: "Accessories / replacements / bundle links for a product.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
      }),
      execute: async (args) => h.get_related_products(args),
    }),

    list_product_media: tool({
      description: "List product images and private documents.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
      }),
      execute: async (args) => h.list_product_media(args),
    }),

    get_sell_compare: tool({
      description:
        "Load UK sell-compare venue rows from Firestore (Gumtree, CeX, Shpock, etc.) for a page slug.",
      inputSchema: z.object({
        slug: z.string().describe("Sell-compare page slug, e.g. sonos-move"),
      }),
      execute: async (args) => h.get_sell_compare(args),
    }),

    list_sell_compare_pages: tool({
      description: "List published sell-compare pages from Firestore.",
      inputSchema: z.object({}),
      execute: async () => h.list_sell_compare_pages(),
    }),

    draft_listing: tool({
      description:
        "Draft a concise Gumtree / Shpock / CeX-oriented listing title and body from a saved have product.",
      inputSchema: z.object({
        query: z
          .string()
          .describe("Product name, brand, model, sku, or Firestore id"),
        platform: z.enum(LIVE_LISTING_PLATFORMS).default("Gumtree"),
      }),
      execute: async (args) => h.draft_listing(args),
    }),

    record_live_listing: tool({
      description:
        "Record that the user posted a live marketplace ad (Gumtree, Shpock, …): mark the have product as selling, save the URL/price in notes, and add a “Your live listing” row on the matching sell-compare page.",
      inputSchema: z.object({
        query: z.string(),
        platform: z.enum(LIVE_LISTING_PLATFORMS),
        url: z.string().url(),
        priceGbp: z.number().nonnegative(),
        sellCompareSlug: z.string().optional(),
        location: z.string().optional(),
        notes: z.string().optional(),
        setWebsite: z.boolean().optional(),
      }),
      execute: async (args) => h.record_live_listing(args),
    }),

    update_listing_status: tool({
      description:
        "Set a have product listingStatus to not_listed, selling, or sold (optional soldWhere / soldAt).",
      inputSchema: z.object({
        query: z.string(),
        listingStatus: z.enum(["not_listed", "selling", "sold"]),
        soldWhere: z.string().optional(),
        soldAt: z.string().optional(),
      }),
      execute: async (args) => h.update_listing_status(args),
    }),

    list_want_research: tool({
      description:
        "Overview of want baskets and want products with research/visit/benchmark counts.",
      inputSchema: z.object({}),
      execute: async () => h.list_want_research(),
    }),

    get_want_details: tool({
      description:
        "Full want product or basket including research visits, UK price benchmarks, links, and buying plan steps.",
      inputSchema: z.object({ query: z.string() }),
      execute: async (args) => h.get_want_details(args),
    }),

    upsert_want_basket: tool({
      description:
        "Create or update a multi-item want shopping plan (e.g. iPad + watches + keyboard).",
      inputSchema: z.object({
        basketId: z.string().optional(),
        title: z.string(),
        blurb: z.string().optional(),
        buyingStage: z.enum(BUYING_STAGE_ENUM).optional(),
        targetTotalGbp: z.number().nullable().optional(),
        currencyNote: z.string().optional(),
        researchSummary: z.string().optional(),
      }),
      execute: async (args) => h.upsert_want_basket(args),
    }),

    upsert_want_product: tool({
      description:
        "Create or update an “I want” product. Always set description when known. Creates/links a Brand profile by default. For photos pass direct imageUrls (https image files or data:image), not gallery HTML pages. Omit unknown optionals — do not send undefined/null placeholders.",
      inputSchema: z.object({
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
        description: z
          .string()
          .optional()
          .describe("Product description / overview (plain or HTML)"),
        researchSummary: z.string().optional(),
        buyingStage: z.enum(BUYING_STAGE_ENUM).optional(),
        wantBasketId: z.string().nullable().optional(),
        brandId: z.string().nullable().optional(),
        ensureBrand: z.boolean().optional(),
        brandWebsite: z.string().url().optional(),
        specifications: z.record(z.string(), z.string()).optional(),
        imageUrls: z
          .array(z.string())
          .optional()
          .describe("Direct image file URLs to store on the product"),
      }),
      execute: async (args) => h.upsert_want_product(args),
    }),

    create_have_product: tool({
      description:
        "Create an owned (I have) product without a prior want. Omit unknown fields. priceBought required unless priceBoughtUnknown:true (e.g. contract handset).",
      inputSchema: z.object({
        name: z.string(),
        brand: z.string(),
        website: z.string().url(),
        priceBought: z.number().nonnegative().optional(),
        priceBoughtUnknown: z.boolean().optional(),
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
        warrantyExpiry: z.string().optional(),
        ensureBrand: z.boolean().optional(),
        imageUrls: z.array(z.string()).optional(),
        ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
        orderReference: z.string().optional(),
        purchaseUrl: z.string().url().optional(),
        retailer: z.string().optional(),
        tags: z.array(z.string()).optional(),
        rejectDuplicate: z.boolean().optional(),
      }),
      execute: async (args) => h.create_have_product(args),
    }),

    update_have_product: tool({
      description:
        "Partial update of an owned product (productId or matchQuery required). Only send fields to change.",
      inputSchema: z.object({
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
        warrantyExpiry: z.string().optional(),
        listingStatus: z.enum(["not_listed", "selling", "sold"]).optional(),
        disposition: z
          .enum(["kept", "selling", "sold", "gifted", "recycled"])
          .optional(),
        ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
        orderReference: z.string().optional(),
        purchaseUrl: z.string().url().optional(),
        retailer: z.string().optional(),
        tags: z.array(z.string()).optional(),
        imageUrls: z.array(z.string()).optional(),
      }),
      execute: async (args) => h.update_have_product(args),
    }),

    update_product: tool({
      description:
        "Partial update any product. Omit fields you do not want to change. Use clearFields to wipe.",
      inputSchema: z.object({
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
      }),
      execute: async (args) => h.update_product(args),
    }),

    upsert_product: tool({
      description: "Create or update a have product (productId / matchQuery / duplicate detection).",
      inputSchema: z.object({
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
      }),
      execute: async (args) => h.upsert_product(args),
    }),

    archive_product: tool({
      description: "Soft-archive or unarchive a product.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        archived: z.boolean().optional(),
      }),
      execute: async (args) => h.archive_product(args),
    }),

    link_products: tool({
      description: "Relate products (accessory_for, trade_in_for, etc).",
      inputSchema: z.object({
        fromProductId: z.string(),
        toProductId: z.string(),
        relation: z.enum(RELATION_ENUM),
        notes: z.string().optional(),
        bidirectional: z.boolean().optional(),
      }),
      execute: async (args) => h.link_products(args),
    }),

    list_brands: tool({
      description: "List saved brand profiles for this user.",
      inputSchema: z.object({}),
      execute: async () => h.list_brands(),
    }),

    upsert_brand: tool({
      description: "Create or update a brand profile (e.g. Apple).",
      inputSchema: z.object({
        brandId: z.string().optional(),
        name: z.string(),
        website: z.string().url().optional(),
        notes: z.string().optional(),
      }),
      execute: async (args) => h.upsert_brand(args),
    }),

    attach_brand_to_product: tool({
      description:
        "Link a brand profile to a product (by brandId or brandName; creates brand if missing).",
      inputSchema: z.object({
        query: z.string(),
        brandId: z.string().optional(),
        brandName: z.string().optional(),
        createIfMissing: z.boolean().optional(),
        website: z.string().url().optional(),
      }),
      execute: async (args) => h.attach_brand_to_product(args),
    }),

    attach_product_images: tool({
      description:
        "Download direct image URLs into product photos (Firebase Storage). Do not pass gallery/HTML page links — use each photo’s image URL or data:image;base64.",
      inputSchema: z.object({
        query: z.string(),
        imageUrls: z.array(z.string()).min(1),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        visibility: z.enum(["private", "public"]).optional(),
        setPrimary: z.boolean().optional(),
        source: z.string().optional(),
      }),
      execute: async (args) => h.attach_product_images(args),
    }),

    upload_product_image: tool({
      description:
        "Attach photos from direct https image URLs (not gallery HTML), data URLs, or base64.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrl: z.string().optional(),
        imageUrls: z.array(z.string()).optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: z
          .object({
            download_url: z.string(),
            file_id: z.string(),
            mime_type: z.string().optional(),
            file_name: z.string().optional(),
          })
          .optional(),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        visibility: z.enum(["private", "public"]).optional(),
        setPrimary: z.boolean().optional(),
        source: z.string().optional(),
      }),
      execute: async (args) => h.upload_product_image(args),
    }),

    replace_product_images: tool({
      description:
        "Clear existing photos (default) and attach new direct image URLs.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrls: z.array(z.string()).min(1),
        clearExisting: z.boolean().optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        tags: z.array(z.string()).optional(),
        source: z.string().optional(),
      }),
      execute: async (args) => h.replace_product_images(args),
    }),

    upload_product_document: tool({
      description: "Attach private receipt/invoice/warranty/contract (image or PDF).",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        fileUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        fileName: z.string().optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        description: z.string().optional(),
        source: z.string().optional(),
      }),
      execute: async (args) => h.upload_product_document(args),
    }),

    update_product_media: tool({
      description: "Update media metadata (category, visibility, tags, description).",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
        visibility: z.enum(["private", "public"]).optional(),
      }),
      execute: async (args) => h.update_product_media(args),
    }),

    set_primary_product_image: tool({
      description: "Set the primary product photo.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
      }),
      execute: async (args) => h.set_primary_product_image(args),
    }),

    remove_product_media: tool({
      description: "Remove a product image or document.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        mediaId: z.string(),
        deleteStorageObject: z.boolean().optional(),
      }),
      execute: async (args) => h.remove_product_media(args),
    }),

    create_media_upload_session: tool({
      description:
        "Signed upload URL workflow when binary cannot be sent via tools. PUT then finalize_media_upload.",
      inputSchema: z.object({
        productId: z.string(),
        fileName: z.string(),
        contentType: z.string(),
        kind: z.enum(["image", "document"]).optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
      }),
      execute: async (args) => h.create_media_upload_session(args),
    }),

    finalize_media_upload: tool({
      description: "Associate a completed signed upload with the product.",
      inputSchema: z.object({
        uploadSessionId: z.string(),
        description: z.string().optional(),
        tags: z.array(z.string()).optional(),
        setPrimary: z.boolean().optional(),
        asDocument: z.boolean().optional(),
      }),
      execute: async (args) => h.finalize_media_upload(args),
    }),

    add_research_visit: tool({
      description:
        "Log a store visit or online check against a want product or basket.",
      inputSchema: z.object({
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
      }),
      execute: async (args) => h.add_research_visit(args),
    }),

    add_price_benchmark: tool({
      description: "Add a UK/US price benchmark for a want item.",
      inputSchema: z.object({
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
        stockStatus: z.enum(["in_stock", "out_of_stock", "unknown", "preorder"]).optional(),
        condition: z.enum(["brand_new", "open_box", "refurbished", "used", "unverified"]).optional(),
        verificationStatus: z.enum(["verified", "unverified", "historical", "conditional"]).optional(),
        historical: z.boolean().optional(),
        retailer: z.string().optional(),
      }),
      execute: async (args) => h.add_price_benchmark(args),
    }),

    add_research_link: tool({
      description: "Attach a research URL to a want product or basket.",
      inputSchema: z.object({
        query: z.string(),
        target: z.enum(["product", "basket"]).optional(),
        label: z.string(),
        url: z.string().url(),
        notes: z.string().optional(),
      }),
      execute: async (args) => h.add_research_link(args),
    }),

    set_buying_plan_steps: tool({
      description: "Replace the buying plan checklist on a want basket or product.",
      inputSchema: z.object({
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
      }),
      execute: async (args) => h.set_buying_plan_steps(args),
    }),

    update_buying_stage: tool({
      description:
        "Set buyingStage: researching | shortlisted | ready_to_buy | ordered | bought | cancelled.",
      inputSchema: z.object({
        query: z.string(),
        target: z.enum(["product", "basket"]).optional(),
        buyingStage: z.enum(BUYING_STAGE_ENUM),
      }),
      execute: async (args) => h.update_buying_stage(args),
    }),

    convert_want_to_have: tool({
      description:
        "Convert want → have. priceBought required unless priceBoughtUnknown:true (no receipt).",
      inputSchema: z.object({
        query: z.string(),
        priceBought: z.number().positive().optional(),
        priceBoughtUnknown: z.boolean().optional(),
        purchaseLocation: z.string().optional(),
        storeId: z.string().optional(),
        notes: z.string().optional(),
        ownershipStatus: z.enum(OWNERSHIP_ENUM).optional(),
        description: z.string().optional(),
      }),
      execute: async (args) => h.convert_want_to_have(args),
    }),

    update_have_disposition: tool({
      description:
        "Set end state for a have item: kept | selling | sold | gifted | recycled.",
      inputSchema: z.object({
        query: z.string(),
        disposition: z.enum(["kept", "selling", "sold", "gifted", "recycled"]),
        soldWhere: z.string().optional(),
        soldAt: z.string().optional(),
      }),
      execute: async (args) => h.update_have_disposition(args),
    }),

    append_product_notes: tool({
      description: "Append research or listing notes to a want or have product.",
      inputSchema: z.object({
        query: z.string(),
        notes: z.string(),
        type: z.enum(["want", "have", "all"]).optional(),
      }),
      execute: async (args) => h.append_product_notes(args),
    }),

    get_user_settings: tool({
      description: "Home currency and user settings. Default home currency is GBP.",
      inputSchema: z.object({}),
      execute: async () => h.get_user_settings(),
    }),

    update_user_settings: tool({
      description: "Set the home currency used for grocery totals and conversions.",
      inputSchema: z.object({ homeCurrency: z.string() }),
      execute: async (args) => h.update_user_settings(args),
    }),

    list_grocery_receipts: tool({
      description:
        "Weekly shopping receipts with original currency, FX, discounts, and home totals.",
      inputSchema: z.object({}),
      execute: async () => h.list_grocery_receipts(),
    }),

    get_grocery_price_history: tool({
      description:
        "Price history for a grocery item or category such as milk, last week or last month.",
      inputSchema: z.object({
        query: z.string().optional(),
        category: z.string().optional(),
        period: z
          .enum(["all", "this_week", "last_week", "this_month", "last_month"])
          .optional(),
      }),
      execute: async (args) => h.get_grocery_price_history(args),
    }),

    grocery_spend_summary: tool({
      description: "Weekly and category grocery spend in the home currency.",
      inputSchema: z.object({}),
      execute: async () => h.grocery_spend_summary(),
    }),

    ask_grocery_price: tool({
      description:
        "Answer grocery price questions from stored receipts, e.g. milk last week.",
      inputSchema: z.object({ query: z.string() }),
      execute: async (args) => h.ask_grocery_price(args),
    }),

    upsert_grocery_receipt: tool({
      description:
        "Save a grocery or household shopping receipt in original currency; converts to home currency.",
      inputSchema: z.object({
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
      }),
      execute: async (args) => h.upsert_grocery_receipt(args),
    }),

    parse_grocery_receipt: tool({
      description:
        "Read a shopping receipt image and infer shop, items, translations, prices, and home-currency conversions. Pass imageUrl or base64.",
      inputSchema: z.object({
        imageUrl: z.string().url().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
      }),
      execute: async (args) => h.parse_grocery_receipt(args),
    }),

    list_store_visits: tool({
      description: "Central shop list with visit counts, last visit, and spend.",
      inputSchema: z.object({}),
      execute: async () => h.list_store_visits(),
    }),

    search_iwoot: tool({
      description:
        "Search I Have, I Want, groceries, receipts, notes, warranties, stores, and brands. Grocery questions return grocery hits.",
      inputSchema: z.object({
        query: z.string(),
        limit: z.number().int().positive().max(100).optional(),
        offset: z.number().int().nonnegative().optional(),
      }),
      execute: async (args) => h.search_iwoot(args),
    }),

    search_grocery_purchases: tool({
      description:
        "Search grocery purchases by English or Danish till names such as almonds or Mandler.",
      inputSchema: z.object({
        query: z.string().optional(),
        category: z.string().optional(),
        period: z
          .enum(["all", "this_week", "last_week", "this_month", "last_month"])
          .optional(),
        storeName: z.string().optional(),
      }),
      execute: async (args) => h.search_grocery_purchases(args),
    }),

    get_receipt: tool({
      description: "Get one receipt with extracted line items.",
      inputSchema: z.object({ receiptId: z.string() }),
      execute: async (args) => h.get_receipt(args),
    }),

    list_grocery_transactions: tool({
      description: "List grocery transactions with VAT, deposit, discount, and image status.",
      inputSchema: z.object({}),
      execute: async () => h.list_grocery_transactions(),
    }),

    get_grocery_transaction: tool({
      description: "Get one grocery transaction with line thumbnails.",
      inputSchema: z.object({ receiptId: z.string() }),
      execute: async (args) => h.get_grocery_transaction(args),
    }),

    search_grocery_products: tool({
      description: "Search reusable grocery products by English or local names.",
      inputSchema: z.object({ query: z.string().optional() }),
      execute: async (args) => h.search_grocery_products(args),
    }),

    import_grocery_receipt: tool({
      description: "Import a grocery receipt idempotently. Stores the image only when bytes are received.",
      inputSchema: z.object({
        receiptNumber: z.string().optional(),
        storeName: z.string().optional(),
        receiptDate: z.string().optional(),
        items: z
          .array(
            z.object({
              name: z.string(),
              discountedPrice: z.number(),
              quantity: z.number().optional(),
              originalPrice: z.number().optional(),
              nameEn: z.string().optional(),
              category: z.string().optional(),
            })
          )
          .optional(),
        totalOriginal: z.number().optional(),
        discountOriginal: z.number().optional(),
        vatOriginal: z.number().optional(),
        depositOriginal: z.number().optional(),
        imageUrl: z.string().optional(),
        base64: z.string().optional(),
      }),
      execute: async (args) => h.import_grocery_receipt(args),
    }),

    upload_receipt_attachment: tool({
      description: "Store the original receipt image on an existing grocery transaction.",
      inputSchema: z.object({
        receiptId: z.string(),
        imageUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
      }),
      execute: async (args) => h.upload_receipt_attachment(args),
    }),

    upsert_grocery_product: tool({
      description: "Create or update a reusable grocery catalogue product.",
      inputSchema: z.object({
        name: z.string(),
        nameEn: z.string().optional(),
        brand: z.string().optional(),
        barcode: z.string().optional(),
        packSize: z.number().optional(),
        category: z.string().optional(),
      }),
      execute: async (args) => h.upsert_grocery_product(args),
    }),

    add_product_image_reference: tool({
      description: "Attach an exact or representative grocery product image.",
      inputSchema: z.object({
        productId: z.string(),
        imageUrl: z.string().optional(),
        matchType: z.enum(["exact", "representative"]).optional(),
        setPrimary: z.boolean().optional(),
      }),
      execute: async (args) => h.add_product_image_reference(args),
    }),

    set_product_thumbnail: tool({
      description: "Set the reusable grocery product thumbnail.",
      inputSchema: z.object({
        productId: z.string(),
        thumbnailUrl: z.string().optional(),
        imageReferenceId: z.string().optional(),
      }),
      execute: async (args) => h.set_product_thumbnail(args),
    }),

    fill_missing_grocery_images: tool({
      description:
        "Backfill reusable grocery catalogue images and receipt thumbnails. Unconfirmed packaging is stored as representative.",
      inputSchema: z.object({
        limit: z.number().optional(),
        productId: z.string().optional(),
      }),
      execute: async (args) => h.fill_missing_grocery_images(args),
    }),

    get_grocery_purchase_history: tool({
      description: "Purchase history for a grocery item, including receipt references.",
      inputSchema: z.object({
        query: z.string().optional(),
        category: z.string().optional(),
        period: z
          .enum(["all", "this_week", "last_week", "this_month", "last_month"])
          .optional(),
      }),
      execute: async (args) => h.get_grocery_purchase_history(args),
    }),

    list_receipts: tool({
      description: "List receipts with optional filters.",
      inputSchema: z.object({
        kind: z.enum(["all", "inventory", "grocery", "household"]).optional(),
        query: z.string().optional(),
        limit: z.number().optional(),
      }),
      execute: async (args) => h.list_receipts(args),
    }),

    attach_product_image: tool({
      description: "Attach a product image from URL or base64.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        imageUrl: z.string().optional(),
        base64: z.string().optional(),
        mimeType: z.string().optional(),
        file: z
          .object({
            download_url: z.string(),
            file_id: z.string(),
            mime_type: z.string().optional(),
            file_name: z.string().optional(),
          })
          .optional(),
        setPrimary: z.boolean().optional(),
        mediaCategory: z.enum(MEDIA_CATEGORY_ENUM).optional(),
      }),
      execute: async (args) => h.attach_product_image(args),
    }),

    audit_inventory_catalogue: tool({
      description: "Dry-run catalogue quality audit. Does not write.",
      inputSchema: z.object({ includeArchived: z.boolean().optional() }),
      execute: async (args) => h.audit_inventory_catalogue({ ...args, dryRun: true }),
    }),

    get_product_history: tool({
      description: "Product purchase date, warranty, and history events.",
      inputSchema: z.object({ productId: z.string() }),
      execute: async (args) => h.get_product_history(args),
    }),

    create_note: tool({
      description: "Create a structured Markdown note.",
      inputSchema: z.object({
        title: z.string(),
        bodyMarkdown: z.string(),
        entityType: z.enum(["product", "want_basket", "receipt", "purchase_group", "research", "project"]),
        entityId: z.string(),
        noteType: z.string().optional(),
        eventDate: z.string().nullable().optional(),
      }),
      execute: async (args) => h.create_note({ ...args, sourceType: "gemini" } as never),
    }),
    list_notes: tool({
      description: "List structured notes.",
      inputSchema: z.object({
        entityType: z.string().optional(),
        entityId: z.string().optional(),
        query: z.string().optional(),
      }),
      execute: async (args) => h.list_notes(args as never),
    }),
    get_note: tool({
      description: "Get one structured note.",
      inputSchema: z.object({ noteId: z.string() }),
      execute: async (args) => h.get_note(args),
    }),
    update_note: tool({
      description: "Update a structured note and keep a revision.",
      inputSchema: z.object({
        noteId: z.string(),
        title: z.string().optional(),
        bodyMarkdown: z.string().optional(),
      }),
      execute: async (args) => h.update_note(args as never),
    }),
    get_note_history: tool({
      description: "Note revision history.",
      inputSchema: z.object({ noteId: z.string() }),
      execute: async (args) => h.get_note_history(args),
    }),
    restore_note_revision: tool({
      description: "Restore a note revision.",
      inputSchema: z.object({
        noteId: z.string(),
        revisionNumber: z.number(),
      }),
      execute: async (args) => h.restore_note_revision(args),
    }),
    search_notes: tool({
      description: "Search structured notes.",
      inputSchema: z.object({ query: z.string() }),
      execute: async (args) => h.search_notes(args),
    }),
    create_tag: tool({
      description: "Create a reusable tag.",
      inputSchema: z.object({
        displayName: z.string(),
        colour: z.string().optional(),
        description: z.string().optional(),
      }),
      execute: async (args) => h.create_tag(args),
    }),
    list_tags: tool({
      description: "List tags.",
      inputSchema: z.object({}),
      execute: async () => h.list_tags(),
    }),
    assign_tag: tool({
      description: "Assign a tag.",
      inputSchema: z.object({
        tagId: z.string(),
        targetType: z.enum(["product", "want_basket", "note", "research", "purchase_group", "receipt"]),
        targetId: z.string(),
      }),
      execute: async (args) => h.assign_tag(args),
    }),
    remove_tag: tool({
      description: "Remove a tag assignment.",
      inputSchema: z.object({
        tagId: z.string(),
        targetType: z.enum(["product", "want_basket", "note", "research", "purchase_group", "receipt"]),
        targetId: z.string(),
      }),
      execute: async (args) => h.remove_tag(args),
    }),
    search_by_tag: tool({
      description: "Search by tag.",
      inputSchema: z.object({
        tagId: z.string().optional(),
        query: z.string().optional(),
      }),
      execute: async (args) => h.search_by_tag(args),
    }),
    get_project_overview: tool({
      description: "Project dashboard for a tag. Alternatives are not double-counted.",
      inputSchema: z.object({
        tagId: z.string().optional(),
        query: z.string().optional(),
      }),
      execute: async (args) => h.get_project_overview(args),
    }),
    get_research_timeline: tool({
      description: "Research timeline for a product or project.",
      inputSchema: z.object({
        query: z.string().optional(),
        productId: z.string().optional(),
        tagId: z.string().optional(),
      }),
      execute: async (args) => h.get_research_timeline(args),
    }),
    list_price_history: tool({
      description: "Price history split into available vs historical/out of stock.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
      }),
      execute: async (args) => h.list_price_history(args),
    }),
    record_stock_status: tool({
      description: "Record stock status on a benchmark.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        stockStatus: z.enum(["in_stock", "out_of_stock", "unknown", "preorder"]),
      }),
      execute: async (args) => h.record_stock_status(args),
    }),
    create_price_watch: tool({
      description: "Create a price or restock watch.",
      inputSchema: z.object({
        productId: z.string().optional(),
        query: z.string().optional(),
        targetPrice: z.number().optional(),
        restockNotificationRequested: z.boolean().optional(),
        kind: z.enum(["user_requested", "iwoot_managed"]).optional(),
      }),
      execute: async (args) => h.create_price_watch(args),
    }),
    list_price_watches: tool({
      description: "List price watches.",
      inputSchema: z.object({ productId: z.string().optional() }),
      execute: async (args) => h.list_price_watches(args),
    }),
    reuse_catalogue_product_image: tool({
      description: "Reuse a catalogue photo without copying serial or condition.",
      inputSchema: z.object({
        targetProductId: z.string(),
        sourceProductId: z.string(),
      }),
      execute: async (args) => h.reuse_catalogue_product_image(args),
    }),
    notes_migration_dry_run: tool({
      description: "Read-only notes and project-tag migration preview.",
      inputSchema: z.object({}),
      execute: async () => h.notes_migration_dry_run(),
    }),
  }
}
