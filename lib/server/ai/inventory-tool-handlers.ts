/**
 * Shared execute handlers for Gemini chat tools and MCP.
 * Keep business logic here (or in lib/server/resale/*); wrappers only adapt SDKs.
 */

import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { getProductById } from "@/lib/server/repositories/products.repository"
import {
  getSellComparePageBySlug,
  listSellComparePages,
} from "@/lib/server/repositories/sell-compare.repository"
import {
  LIVE_LISTING_PLATFORMS,
  recordLiveListing,
  updateProductListingStatus,
  type LiveListingPlatform,
  type RecordLiveListingInput,
} from "@/lib/server/resale/record-live-listing"
import {
  addPriceBenchmark,
  addResearchLink,
  addResearchVisit,
  appendProductNotes,
  convertWantToHave,
  getWantDetails,
  listWantResearchContext,
  setBuyingPlanSteps,
  updateBuyingStage,
  updateHaveDisposition,
  upsertWantBasket,
  upsertWantProduct,
} from "@/lib/server/resale/want-research"
import {
  attachBrandToProduct,
  listBrands,
  upsertBrand,
} from "@/lib/server/resale/brands"
import {
  attachProductImages,
  auditProductImages,
  cacheExternalProductImages,
  createMediaUploadSession,
  finalizeMediaUpload,
  listProductMedia,
  removeProductMedia,
  reorderProductImages,
  replaceProductImages,
  setPrimaryProductImage,
  updateProductMedia,
  uploadProductDocument,
  uploadProductImage,
} from "@/lib/server/resale/product-media"
import {
  archiveProduct,
  auditInventory,
  getProductDetails,
  getRelatedProducts,
  linkProducts,
  searchProducts,
  updateProductFields,
  upsertProduct,
} from "@/lib/server/resale/product-inventory"
import { upsertHaveProduct } from "@/lib/server/resale/have-products"
import {
  answerGroceryPriceQuery,
  groceryHistoryForUser,
  groceryOverview,
  grocerySpendSummary,
  readUserSettings,
  saveUserSettings,
  searchGroceryPurchases,
} from "@/lib/server/groceries"
import {
  addProductImageReference,
  fillMissingGroceryImages,
  getGroceryTransaction,
  importGroceryReceipt,
  listGroceryTransactions,
  saveGroceryReceipt,
  searchGroceryProducts,
  setProductThumbnail,
  uploadReceiptAttachment,
  upsertGroceryProduct,
} from "@/lib/server/grocery-import"
import {
  auditGroceryReceipts,
  compareGroceryPrices,
  findUnprocessedReceipts,
  getReceiptForUser,
  getReceiptLineItems,
  linkReceiptToProduct,
  listReceiptsForUser,
  reconcileReceiptForUser,
  reprocessReceiptForUser,
  searchReceipts,
  updateReceiptLine,
} from "@/lib/server/receipt-ops"
import { searchIwoot } from "@/lib/server/search-iwoot"
import { catalogueAudit } from "@/lib/server/catalogue-audit"
import {
  appendProductHistoryEvent,
  getProductHistory,
  updateProductPurchaseDetails,
} from "@/lib/server/product-history"
import { migrationDryRun } from "@/lib/server/migration-dry-run"
import {
  createNote,
  getNote,
  getNoteHistory,
  listNotes,
  restoreNoteRevision,
  searchNotes,
  updateNote,
} from "@/lib/server/resale/notes"
import {
  assignTag,
  createTag,
  listTags,
  mergeTags,
  removeTag,
  renameTag,
  searchByTag,
} from "@/lib/server/resale/tags"
import { getProjectOverview, getResearchTimeline } from "@/lib/server/resale/projects"
import {
  createPriceWatch,
  listPriceHistory,
  listPriceWatches,
  recordStockStatus,
} from "@/lib/server/resale/price-watches"
import { reuseCatalogueProductImage } from "@/lib/server/resale/catalogue-image-reuse"
import { notesMigrationDryRun } from "@/lib/server/notes-migration"
import type { GroceryPeriod } from "@/lib/utils/grocery-history"
import {
  loadReceiptImageBytes,
  parseGroceryReceiptImage,
} from "@/lib/server/ai/grocery-receipt-parse"
import type { HaveProduct, ListingStatus, Product, WantProduct } from "@/lib/types/product"
import type { BuyingStage, HaveDisposition } from "@/lib/types/want-research"
import { getListingPlatforms, getListingStatus } from "@/lib/utils/product-listing"
import { htmlToPlainText } from "@/lib/utils/html-plain-text"
import { matchOwnedProduct } from "@/lib/utils/match-owned-product"
import { normalizeProductImages } from "@/lib/utils/product-images"

export { LIVE_LISTING_PLATFORMS }

function priceResearchSummary(w: WantProduct) {
  const benchmarks = w.priceBenchmarks || []
  const gbp = benchmarks
    .map((b) => b.priceGbp)
    .filter((n): n is number => typeof n === "number" && !Number.isNaN(n))
  return {
    researchVisitCount: w.researchVisits?.length ?? 0,
    priceBenchmarkCount: benchmarks.length,
    researchLinkCount: w.researchLinks?.length ?? 0,
    priceResearch:
      gbp.length > 0
        ? {
            minGbp: Math.min(...gbp),
            maxGbp: Math.max(...gbp),
            venues: benchmarks.map((b) => b.venue).slice(0, 8),
          }
        : null,
  }
}

export function summarizeProduct(p: Product) {
  const images = normalizeProductImages(p.images)
  const base = {
    id: p.id,
    type: p.type,
    name: p.name,
    brand: p.brand,
    brandId: p.brandId ?? null,
    model: p.model ?? null,
    sku: p.sku ?? null,
    originalPrice: p.originalPrice,
    date: p.date,
    website: p.website,
    notes: p.notes ?? null,
    notesPreview: p.notesPreview ?? null,
    tagIds: p.tagIds ?? [],
    descriptionPreview: htmlToPlainText(p.description || "").slice(0, 240) || null,
    imageCount: images.length,
  }
  if (p.type === "have") {
    const h = p as HaveProduct
    return {
      ...base,
      priceBought: h.priceBought,
      listingStatus: getListingStatus(h),
      listingPlatforms: getListingPlatforms(h),
      disposition: h.disposition ?? null,
      condition: h.condition ?? null,
      purchaseLocation: h.purchaseLocation ?? null,
      researchVisitCount: h.researchVisits?.length ?? 0,
    }
  }
  const w = p as WantProduct
  return {
    ...base,
    currentPrice: w.currentPrice ?? null,
    targetPrice: w.targetPrice ?? null,
    buyingStage: w.buyingStage ?? null,
    wantBasketId: w.wantBasketId ?? null,
    ...priceResearchSummary(w),
  }
}

export function createInventoryToolHandlers(uid: string) {
  return {
    list_inventory: async (args: { type?: "all" | "want" | "have" }) => {
      const type = args.type ?? "all"
      const products = await listProductsByUser(
        uid,
        type === "all" ? undefined : type
      )
      return {
        count: products.length,
        products: products.map(summarizeProduct),
      }
    },

    get_product: async (args: { productId: string }) => {
      const product = await getProductById(args.productId)
      if (!product || product.userId !== uid) {
        return { error: "Product not found" }
      }
      const summary = summarizeProduct(product)
      if (product.type === "want") {
        const w = product as WantProduct
        return {
          ...summary,
          description: w.description ?? null,
          researchSummary: w.researchSummary ?? null,
          priceBenchmarks: w.priceBenchmarks ?? [],
          researchVisits: w.researchVisits ?? [],
          researchLinks: w.researchLinks ?? [],
          images: normalizeProductImages(w.images),
        }
      }
      return {
        ...summary,
        description: product.description ?? null,
        images: normalizeProductImages(product.images),
      }
    },

    search_products: (args: Parameters<typeof searchProducts>[1]) =>
      searchProducts(uid, args),

    audit_inventory: (args: Parameters<typeof auditInventory>[1]) =>
      auditInventory(uid, args ?? {}),

    get_product_details: (args: Parameters<typeof getProductDetails>[1]) =>
      getProductDetails(uid, args),

    get_related_products: (args: Parameters<typeof getRelatedProducts>[1]) =>
      getRelatedProducts(uid, args),

    list_product_media: (args: Parameters<typeof listProductMedia>[1]) =>
      listProductMedia(uid, args),

    list_sell_compare_pages: async () => {
      const pages = await listSellComparePages({ publishedOnly: true })
      return {
        pages: pages.map((e) => ({
          slug: e.slug,
          path: e.path,
          title: e.title,
          blurb: e.blurb,
        })),
      }
    },

    get_sell_compare: async (args: { slug: string }) => {
      const entry = await getSellComparePageBySlug(args.slug)
      if (!entry) return { error: "Unknown slug" }
      return {
        title: entry.title,
        path: entry.path,
        blurb: entry.blurb,
        venues: entry.venues,
      }
    },

    draft_listing: async (args: {
      query: string
      platform?: LiveListingPlatform
    }) => {
      const platform = args.platform ?? "Gumtree"
      const products = await listProductsByUser(uid, "have")
      const product =
        products.find((p) => p.id === args.query.trim()) ||
        matchOwnedProduct(products, args.query)
      if (!product || product.type !== "have") {
        return { error: "No matching have product in inventory" }
      }
      const h = product as HaveProduct
      const condition = h.condition || "Good"
      const desc = htmlToPlainText(h.description || "").slice(0, 400)
      const title = `${product.brand} ${product.name}${product.model ? ` (${product.model})` : ""} — ${condition}`
      const body = [
        `${product.brand} ${product.name}${product.model ? `, model ${product.model}` : ""}${product.sku ? `, SKU ${product.sku}` : ""}.`,
        `Condition: ${condition}.`,
        h.purchaseLocation ? `Bought from: ${h.purchaseLocation}.` : null,
        `Paid £${h.priceBought.toFixed(2)} (tracker). Asking price for ${platform} — check sell-compare before posting.`,
        desc || null,
        "Collection or postage as agreed. Happy to demo if local.",
      ]
        .filter(Boolean)
        .join("\n\n")
      return {
        productId: product.id,
        platform,
        title,
        body,
        tip: "Open /sell-compare for venue price ranges before you set an asking price.",
      }
    },

    record_live_listing: (args: RecordLiveListingInput) =>
      recordLiveListing(uid, args),

    update_listing_status: (args: {
      query: string
      listingStatus: ListingStatus
      soldWhere?: string
      soldAt?: string
    }) => updateProductListingStatus(uid, args),

    list_want_research: () => listWantResearchContext(uid),

    get_want_details: (args: { query: string }) => getWantDetails(uid, args.query),

    upsert_want_basket: (
      args: Parameters<typeof upsertWantBasket>[1]
    ) => upsertWantBasket(uid, args),

    upsert_want_product: (
      args: Parameters<typeof upsertWantProduct>[1]
    ) => upsertWantProduct(uid, args),

    create_have_product: (
      args: Parameters<typeof upsertHaveProduct>[1]
    ) => upsertHaveProduct(uid, { ...args, productId: undefined }),

    update_have_product: (
      args: Parameters<typeof upsertHaveProduct>[1]
    ) => {
      if (!args.productId && !args.matchQuery) {
        return Promise.resolve({
          ok: false as const,
          error: "productId or matchQuery is required for update_have_product",
        })
      }
      return upsertHaveProduct(uid, args)
    },

    upsert_have_product: (
      args: Parameters<typeof upsertHaveProduct>[1]
    ) => upsertHaveProduct(uid, args),

    update_product: (args: Parameters<typeof updateProductFields>[1]) =>
      updateProductFields(uid, args),

    upsert_product: (args: Parameters<typeof upsertProduct>[1]) =>
      upsertProduct(uid, args),

    archive_product: (args: Parameters<typeof archiveProduct>[1]) =>
      archiveProduct(uid, args),

    link_products: (args: Parameters<typeof linkProducts>[1]) =>
      linkProducts(uid, args),

    list_brands: () => listBrands(uid),

    upsert_brand: (args: Parameters<typeof upsertBrand>[1]) =>
      upsertBrand(uid, args),

    attach_brand_to_product: (
      args: Parameters<typeof attachBrandToProduct>[1]
    ) => attachBrandToProduct(uid, args),

    attach_product_images: (
      args: Parameters<typeof attachProductImages>[1]
    ) => attachProductImages(uid, args),

    replace_product_images: (
      args: Parameters<typeof replaceProductImages>[1]
    ) => replaceProductImages(uid, args),

    upload_product_image: (args: Parameters<typeof uploadProductImage>[1]) =>
      uploadProductImage(uid, args),

    upload_product_document: (
      args: Parameters<typeof uploadProductDocument>[1]
    ) => uploadProductDocument(uid, args),

    update_product_media: (args: Parameters<typeof updateProductMedia>[1]) =>
      updateProductMedia(uid, args),

    set_primary_product_image: (
      args: Parameters<typeof setPrimaryProductImage>[1]
    ) => setPrimaryProductImage(uid, args),

    remove_product_media: (args: Parameters<typeof removeProductMedia>[1]) =>
      removeProductMedia(uid, args),

    create_media_upload_session: (
      args: Parameters<typeof createMediaUploadSession>[1]
    ) => createMediaUploadSession(uid, args),

    finalize_media_upload: (args: Parameters<typeof finalizeMediaUpload>[1]) =>
      finalizeMediaUpload(uid, args),

    add_research_visit: (
      args: Parameters<typeof addResearchVisit>[1]
    ) => addResearchVisit(uid, args),

    add_price_benchmark: (
      args: Parameters<typeof addPriceBenchmark>[1]
    ) => addPriceBenchmark(uid, args),

    add_research_link: (
      args: Parameters<typeof addResearchLink>[1]
    ) => addResearchLink(uid, args),

    set_buying_plan_steps: (
      args: Parameters<typeof setBuyingPlanSteps>[1]
    ) => setBuyingPlanSteps(uid, args),

    update_buying_stage: (args: {
      query: string
      target?: "product" | "basket"
      buyingStage: BuyingStage
    }) => updateBuyingStage(uid, args),

    convert_want_to_have: (
      args: Parameters<typeof convertWantToHave>[1]
    ) => convertWantToHave(uid, args),

    update_have_disposition: (args: {
      query: string
      disposition: HaveDisposition
      soldWhere?: string
      soldAt?: string
    }) => updateHaveDisposition(uid, args),

    append_product_notes: (
      args: Parameters<typeof appendProductNotes>[1]
    ) => appendProductNotes(uid, args),

    get_user_settings: () => readUserSettings(uid),

    update_user_settings: (args: { homeCurrency: string }) =>
      saveUserSettings(uid, args.homeCurrency),

    list_grocery_receipts: async () => {
      const listed = await listGroceryTransactions(uid)
      const overview = await groceryOverview(uid)
      return {
        homeCurrency: overview.homeCurrency,
        count: listed.count,
        receipts: listed.receipts,
      }
    },

    list_grocery_transactions: () => listGroceryTransactions(uid),

    get_grocery_transaction: (args: { receiptId: string }) =>
      getGroceryTransaction(uid, args.receiptId),

    get_grocery_price_history: (args: {
      query?: string
      category?: string
      period?: GroceryPeriod
    }) => groceryHistoryForUser(uid, args),

    grocery_spend_summary: () => grocerySpendSummary(uid),

    ask_grocery_price: (args: { query: string }) =>
      answerGroceryPriceQuery(uid, args.query),

    upsert_grocery_receipt: async (args: {
      receiptNumber: string
      storeName: string
      receiptDate: string
      kind?: "grocery" | "household"
      originalCurrency?: string
      totalOriginal?: number
      discountOriginal?: number
      vatOriginal?: number
      depositOriginal?: number
      paymentMethod?: string
      notes?: string
      items: Array<{
        name: string
        nameEn?: string
        category?: string
        quantity?: number
        originalPrice?: number
        discountedPrice: number
        lineTotal?: number
        brand?: string
      }>
    }) =>
      saveGroceryReceipt(uid, {
        receiptNumber: args.receiptNumber,
        storeName: args.storeName,
        receiptDate: args.receiptDate,
        kind: args.kind ?? "grocery",
        originalCurrency: args.originalCurrency,
        totalOriginal: args.totalOriginal,
        discountOriginal: args.discountOriginal,
        vatOriginal: args.vatOriginal,
        depositOriginal: args.depositOriginal,
        paymentMethod: args.paymentMethod,
        notes: args.notes,
        userId: uid,
        totalAmount: 0,
        items: args.items.map((item, index) => ({
          id: String(index + 1),
          productId: "",
          name: item.name,
          nameEn: item.nameEn,
          category: item.category,
          quantity: item.quantity ?? 1,
          originalPrice: item.originalPrice ?? item.discountedPrice,
          discountedPrice: item.discountedPrice,
          lineTotal: item.lineTotal,
          brand: item.brand,
        })),
      }),

    import_grocery_receipt: (
      args: Parameters<typeof importGroceryReceipt>[1]
    ) => importGroceryReceipt(uid, args),

    upload_receipt_attachment: (
      args: Parameters<typeof uploadReceiptAttachment>[1]
    ) => uploadReceiptAttachment(uid, args),

    search_grocery_products: (args: { query?: string }) =>
      searchGroceryProducts(uid, args.query),

    upsert_grocery_product: (
      args: Parameters<typeof upsertGroceryProduct>[1]
    ) => upsertGroceryProduct(uid, args),

    add_product_image_reference: (
      args: Parameters<typeof addProductImageReference>[1]
    ) => addProductImageReference(uid, args),

    set_product_thumbnail: (
      args: Parameters<typeof setProductThumbnail>[1]
    ) => setProductThumbnail(uid, args),

    fill_missing_grocery_images: (args?: { limit?: number; productId?: string }) =>
      fillMissingGroceryImages(uid, args ?? {}),

    parse_grocery_receipt: async (args: {
      imageUrl?: string
      base64?: string
      mimeType?: string
      file?: { download_url: string; mime_type?: string }
    }) => {
      const image = await loadReceiptImageBytes(args)
      return parseGroceryReceiptImage(uid, image)
    },

    list_store_visits: async () => {
      const overview = await groceryOverview(uid)
      return { homeCurrency: overview.homeCurrency, shops: overview.shops }
    },

    search_iwoot: (args: Parameters<typeof searchIwoot>[1]) => searchIwoot(uid, args),

    list_receipts: (args: Parameters<typeof listReceiptsForUser>[1]) =>
      listReceiptsForUser(uid, args ?? {}),

    search_receipts: (args: Parameters<typeof searchReceipts>[1]) =>
      searchReceipts(uid, args),

    get_receipt: (args: { receiptId: string }) =>
      getReceiptForUser(uid, args.receiptId),

    get_receipt_line_items: (args: { receiptId: string }) =>
      getReceiptLineItems(uid, args.receiptId),

    reconcile_receipt: (args: { receiptId: string }) =>
      reconcileReceiptForUser(uid, args.receiptId),

    reprocess_receipt: (args: { receiptId: string; dryRun?: boolean }) =>
      reprocessReceiptForUser(uid, args),

    find_unprocessed_receipts: () => findUnprocessedReceipts(uid),

    process_receipt: async (args: {
      imageUrl?: string
      base64?: string
      mimeType?: string
    }) => {
      const image = await loadReceiptImageBytes(args)
      return parseGroceryReceiptImage(uid, image)
    },

    prepare_document_upload: (
      args: Parameters<typeof createMediaUploadSession>[1]
    ) => createMediaUploadSession(uid, { ...args, kind: args.kind || "document" }),

    upload_receipt: async (args: {
      receiptNumber?: string
      storeName?: string
      receiptDate?: string
      imageUrl?: string
      base64?: string
      mimeType?: string
      file?: { download_url: string; mime_type?: string; file_name?: string }
    }) => {
      if (!args.imageUrl && !args.base64 && !args.file?.download_url) {
        return { ok: false as const, error: "Receipt image is required" }
      }
      const image = await loadReceiptImageBytes(args)
      const parsed = await parseGroceryReceiptImage(uid, image)
      return {
        ok: true as const,
        saved: false,
        draft: parsed?.draft ?? null,
        note: "Review the draft, then call upsert_grocery_receipt. Saving the image alone does not process line items.",
      }
    },

    link_receipt_to_product: (
      args: Parameters<typeof linkReceiptToProduct>[1]
    ) => linkReceiptToProduct(uid, args),

    update_receipt_line: (args: Parameters<typeof updateReceiptLine>[1]) =>
      updateReceiptLine(uid, args),

    list_grocery_purchases: (args: {
      query?: string
      category?: string
      period?: "all" | "this_week" | "last_week" | "this_month" | "last_month"
    }) => searchGroceryPurchases(uid, args),

    search_grocery_purchases: (args: {
      query?: string
      category?: string
      period?: "all" | "this_week" | "last_week" | "this_month" | "last_month"
      storeName?: string
    }) => searchGroceryPurchases(uid, args),

    get_grocery_purchase_history: (args: {
      query?: string
      category?: string
      period?: "all" | "this_week" | "last_week" | "this_month" | "last_month"
    }) => searchGroceryPurchases(uid, args),

    get_grocery_receipt_items: (args: { receiptId: string }) =>
      getReceiptLineItems(uid, args.receiptId),

    upsert_grocery_purchase: async (args: {
      receiptNumber: string
      storeName: string
      receiptDate: string
      kind?: "grocery" | "household"
      originalCurrency?: string
      totalOriginal?: number
      notes?: string
      items: Array<{
        name: string
        nameEn?: string
        category?: string
        quantity?: number
        originalPrice?: number
        discountedPrice: number
      }>
    }) => {
      const h = createInventoryToolHandlers(uid)
      return h.upsert_grocery_receipt(args)
    },

    compare_grocery_prices: (args: { query: string }) =>
      compareGroceryPrices(uid, args),

    get_grocery_spending: () => grocerySpendSummary(uid),

    audit_grocery_receipts: () => auditGroceryReceipts(uid),

    prepare_image_upload: (
      args: Parameters<typeof createMediaUploadSession>[1]
    ) => createMediaUploadSession(uid, args),

    attach_product_image: (args: Parameters<typeof uploadProductImage>[1]) =>
      uploadProductImage(uid, args),

    add_product_image_from_url: (
      args: Parameters<typeof uploadProductImage>[1]
    ) => uploadProductImage(uid, { ...args, source: args.source || "url" }),

    list_product_images: (args: Parameters<typeof listProductMedia>[1]) =>
      listProductMedia(uid, args),

    update_image_metadata: (args: Parameters<typeof updateProductMedia>[1]) =>
      updateProductMedia(uid, args),

    reorder_product_images: (
      args: Parameters<typeof reorderProductImages>[1]
    ) => reorderProductImages(uid, args),

    remove_product_image: (args: Parameters<typeof removeProductMedia>[1]) =>
      removeProductMedia(uid, args),

    audit_product_images: (args?: Parameters<typeof auditProductImages>[1]) =>
      auditProductImages(uid, args ?? {}),

    attach_product_document: (
      args: Parameters<typeof uploadProductDocument>[1]
    ) => uploadProductDocument(uid, args),

    cache_external_product_images: (
      args: Parameters<typeof cacheExternalProductImages>[1]
    ) => cacheExternalProductImages(uid, args),

    audit_inventory_catalogue: (
      args?: Parameters<typeof catalogueAudit>[1]
    ) => catalogueAudit(uid, args ?? { dryRun: true }),

    enrich_product: (args: Parameters<typeof updateProductFields>[1]) =>
      updateProductFields(uid, args),

    find_missing_product_information: (
      args?: Parameters<typeof catalogueAudit>[1]
    ) => catalogueAudit(uid, args ?? { dryRun: true }),

    get_product_history: (args: { productId: string }) =>
      getProductHistory(uid, args.productId),

    append_product_history: (
      args: Parameters<typeof appendProductHistoryEvent>[1]
    ) => appendProductHistoryEvent(uid, args),

    update_product_purchase_details: (
      args: Parameters<typeof updateProductPurchaseDetails>[1]
    ) => updateProductPurchaseDetails(uid, args),

    migration_dry_run: () => migrationDryRun(uid),

    notes_migration_dry_run: () => notesMigrationDryRun(uid),

    create_note: (args: Parameters<typeof createNote>[1]) => createNote(uid, args),
    list_notes: (args: Parameters<typeof listNotes>[1]) => listNotes(uid, args ?? {}),
    get_note: (args: { noteId: string }) => getNote(uid, args.noteId),
    update_note: (args: Parameters<typeof updateNote>[1]) => updateNote(uid, args),
    get_note_history: (args: { noteId: string }) => getNoteHistory(uid, args.noteId),
    restore_note_revision: (args: Parameters<typeof restoreNoteRevision>[1]) =>
      restoreNoteRevision(uid, args),
    search_notes: (args: Parameters<typeof searchNotes>[1]) => searchNotes(uid, args),

    create_tag: (args: Parameters<typeof createTag>[1]) => createTag(uid, args),
    list_tags: () => listTags(uid),
    rename_tag: (args: Parameters<typeof renameTag>[1]) => renameTag(uid, args),
    merge_tags: (args: Parameters<typeof mergeTags>[1]) => mergeTags(uid, args),
    assign_tag: (args: Parameters<typeof assignTag>[1]) => assignTag(uid, args),
    remove_tag: (args: Parameters<typeof removeTag>[1]) => removeTag(uid, args),
    search_by_tag: (args: Parameters<typeof searchByTag>[1]) => searchByTag(uid, args),

    get_project_overview: (args: Parameters<typeof getProjectOverview>[1]) =>
      getProjectOverview(uid, args),
    get_research_timeline: (args: Parameters<typeof getResearchTimeline>[1]) =>
      getResearchTimeline(uid, args),

    list_price_history: (args: Parameters<typeof listPriceHistory>[1]) =>
      listPriceHistory(uid, args),
    record_stock_status: (args: Parameters<typeof recordStockStatus>[1]) =>
      recordStockStatus(uid, args),
    create_price_watch: (args: Parameters<typeof createPriceWatch>[1]) =>
      createPriceWatch(uid, args),
    list_price_watches: (args?: Parameters<typeof listPriceWatches>[1]) =>
      listPriceWatches(uid, args ?? {}),

    reuse_catalogue_product_image: (
      args: Parameters<typeof reuseCatalogueProductImage>[1]
    ) => reuseCatalogueProductImage(uid, args),
  }
}

export type InventoryToolHandlers = ReturnType<typeof createInventoryToolHandlers>
