import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  makeHaveProduct,
  OTHER_UID,
  TEST_UID,
} from "@/tests/fixtures/products"

vi.mock("@/lib/server/repositories/products.repository", () => ({
  getProductById: vi.fn(),
  listProductsByUser: vi.fn(),
}))

vi.mock("@/lib/server/repositories/sell-compare.repository", () => ({
  getSellComparePageBySlug: vi.fn(),
  listSellComparePages: vi.fn().mockResolvedValue([]),
}))

vi.mock("@/lib/server/resale/want-research", () => ({
  addPriceBenchmark: vi.fn(),
  addResearchLink: vi.fn(),
  addResearchVisit: vi.fn(),
  appendProductNotes: vi.fn(),
  convertWantToHave: vi.fn(),
  getWantDetails: vi.fn(),
  listWantResearchContext: vi.fn(),
  setBuyingPlanSteps: vi.fn(),
  updateBuyingStage: vi.fn(),
  updateHaveDisposition: vi.fn(),
  upsertWantBasket: vi.fn(),
  upsertWantProduct: vi.fn(),
}))

vi.mock("@/lib/server/resale/brands", () => ({
  attachBrandToProduct: vi.fn(),
  listBrands: vi.fn(),
  upsertBrand: vi.fn(),
}))

vi.mock("@/lib/server/resale/product-media", () => ({
  attachProductImages: vi.fn(),
  auditProductImages: vi.fn(),
  cacheExternalProductImages: vi.fn(),
  createMediaUploadSession: vi.fn(),
  finalizeMediaUpload: vi.fn(),
  listProductMedia: vi.fn(),
  removeProductMedia: vi.fn(),
  reorderProductImages: vi.fn(),
  replaceProductImages: vi.fn(),
  setPrimaryProductImage: vi.fn(),
  updateProductMedia: vi.fn(),
  uploadProductDocument: vi.fn(),
  uploadProductImage: vi.fn(),
}))

vi.mock("@/lib/server/resale/product-inventory", () => ({
  archiveProduct: vi.fn(),
  auditInventory: vi.fn(),
  getProductDetails: vi.fn(),
  getRelatedProducts: vi.fn(),
  linkProducts: vi.fn(),
  searchProducts: vi.fn(),
  updateProductFields: vi.fn(),
  upsertProduct: vi.fn(),
}))

vi.mock("@/lib/server/resale/have-products", () => ({
  upsertHaveProduct: vi.fn(),
}))

vi.mock("@/lib/server/groceries", () => ({
  answerGroceryPriceQuery: vi.fn(),
  groceryHistoryForUser: vi.fn(),
  groceryOverview: vi.fn(),
  grocerySpendSummary: vi.fn(),
  prepareReceiptForSave: vi.fn(),
  readUserSettings: vi.fn(),
  saveUserSettings: vi.fn(),
  searchGroceryPurchases: vi.fn(),
}))

vi.mock("@/lib/server/receipt-ops", () => ({
  auditGroceryReceipts: vi.fn(),
  compareGroceryPrices: vi.fn(),
  findUnprocessedReceipts: vi.fn(),
  getReceiptForUser: vi.fn(),
  getReceiptLineItems: vi.fn(),
  linkReceiptToProduct: vi.fn(),
  listReceiptsForUser: vi.fn(),
  reconcileReceiptForUser: vi.fn(),
  reprocessReceiptForUser: vi.fn(),
  searchReceipts: vi.fn(),
  updateReceiptLine: vi.fn(),
}))

vi.mock("@/lib/server/search-iwoot", () => ({
  searchIwoot: vi.fn(),
}))

vi.mock("@/lib/server/catalogue-audit", () => ({
  catalogueAudit: vi.fn(),
}))

vi.mock("@/lib/server/product-history", () => ({
  appendProductHistoryEvent: vi.fn(),
  getProductHistory: vi.fn(),
  updateProductPurchaseDetails: vi.fn(),
}))

vi.mock("@/lib/server/migration-dry-run", () => ({
  migrationDryRun: vi.fn(),
}))

vi.mock("@/lib/server/notes-migration", () => ({
  notesMigrationDryRun: vi.fn(),
}))

vi.mock("@/lib/server/resale/notes", () => ({
  createNote: vi.fn(),
  getNote: vi.fn(),
  getNoteHistory: vi.fn(),
  listNotes: vi.fn(),
  restoreNoteRevision: vi.fn(),
  searchNotes: vi.fn(),
  updateNote: vi.fn(),
}))

vi.mock("@/lib/server/resale/tags", () => ({
  assignTag: vi.fn(),
  createTag: vi.fn(),
  listTags: vi.fn(),
  mergeTags: vi.fn(),
  removeTag: vi.fn(),
  renameTag: vi.fn(),
  searchByTag: vi.fn(),
}))

vi.mock("@/lib/server/resale/projects", () => ({
  getProjectOverview: vi.fn(),
  getResearchTimeline: vi.fn(),
}))

vi.mock("@/lib/server/resale/price-watches", () => ({
  createPriceWatch: vi.fn(),
  listPriceHistory: vi.fn(),
  listPriceWatches: vi.fn(),
  recordStockStatus: vi.fn(),
}))

vi.mock("@/lib/server/resale/catalogue-image-reuse", () => ({
  reuseCatalogueProductImage: vi.fn(),
}))

vi.mock("@/lib/server/ai/grocery-receipt-parse", () => ({
  loadReceiptImageBytes: vi.fn(),
  parseGroceryReceiptImage: vi.fn(),
}))

vi.mock("@/lib/server/grocery-import", () => ({
  listGroceryTransactions: vi.fn(),
  getGroceryTransaction: vi.fn(),
  saveGroceryReceipt: vi.fn(),
  importGroceryReceipt: vi.fn(),
  uploadReceiptAttachment: vi.fn(),
  searchGroceryProducts: vi.fn(),
  upsertGroceryProduct: vi.fn(),
  addProductImageReference: vi.fn(),
  setProductThumbnail: vi.fn(),
  fillMissingGroceryImages: vi.fn(),
}))

vi.mock("@/lib/server/repositories/receipts.repository", () => ({
  createReceiptDoc: vi.fn(),
  listReceiptsByUser: vi.fn(),
}))

vi.mock("@/lib/server/resale/record-live-listing", () => ({
  LIVE_LISTING_PLATFORMS: ["Gumtree", "Shpock", "eBay", "Facebook", "Other"] as const,
  recordLiveListing: vi.fn(),
  updateProductListingStatus: vi.fn(),
}))

import {
  getProductById,
  listProductsByUser,
} from "@/lib/server/repositories/products.repository"
import { createInventoryToolHandlers } from "@/lib/server/ai/inventory-tool-handlers"
import { upsertHaveProduct } from "@/lib/server/resale/have-products"

/** P0 + shared tools that chat and MCP must both expose via handlers. */
const REQUIRED_HANDLER_TOOLS = [
  "list_inventory",
  "get_product",
  "search_products",
  "audit_inventory",
  "get_product_details",
  "create_have_product",
  "update_have_product",
  "upsert_have_product",
  "update_product",
  "upsert_product",
  "archive_product",
  "link_products",
  "get_related_products",
  "attach_product_images",
  "replace_product_images",
  "upload_product_image",
  "upload_product_document",
  "list_product_media",
  "update_product_media",
  "set_primary_product_image",
  "remove_product_media",
  "create_media_upload_session",
  "finalize_media_upload",
  "get_user_settings",
  "update_user_settings",
  "list_grocery_receipts",
  "get_grocery_price_history",
  "grocery_spend_summary",
  "ask_grocery_price",
  "upsert_grocery_receipt",
  "parse_grocery_receipt",
  "list_store_visits",
  "search_iwoot",
  "search_grocery_purchases",
  "get_receipt",
  "attach_product_image",
  "prepare_image_upload",
  "reorder_product_images",
  "audit_inventory_catalogue",
  "migration_dry_run",
  "list_grocery_transactions",
  "get_grocery_transaction",
  "import_grocery_receipt",
  "upload_receipt_attachment",
  "search_grocery_products",
  "upsert_grocery_product",
  "add_product_image_reference",
  "set_product_thumbnail",
  "fill_missing_grocery_images",
  "get_grocery_purchase_history",
  "append_product_notes",
  "create_note",
  "list_notes",
  "get_note",
  "update_note",
  "get_note_history",
  "restore_note_revision",
  "search_notes",
  "create_tag",
  "list_tags",
  "assign_tag",
  "remove_tag",
  "search_by_tag",
  "get_project_overview",
  "get_research_timeline",
  "list_price_history",
  "record_stock_status",
  "create_price_watch",
  "list_price_watches",
] as const

describe("createInventoryToolHandlers (architecture)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("exposes a single shared P0 tool surface for chat + MCP", () => {
    const h = createInventoryToolHandlers(TEST_UID)
    for (const name of REQUIRED_HANDLER_TOOLS) {
      expect(h).toHaveProperty(name)
      expect(typeof h[name]).toBe("function")
    }
  })

  it("denies get_product for another user’s document", async () => {
    vi.mocked(getProductById).mockResolvedValue(
      makeHaveProduct({ id: "secret", userId: OTHER_UID })
    )
    const h = createInventoryToolHandlers(TEST_UID)
    await expect(h.get_product({ productId: "secret" })).resolves.toEqual({
      error: "Product not found",
    })
  })

  it("summarizes only the signed-in user’s inventory", async () => {
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeHaveProduct({ id: "mine", name: "Duo" }),
    ])
    const h = createInventoryToolHandlers(TEST_UID)
    const result = await h.list_inventory({ type: "have" })
    expect(listProductsByUser).toHaveBeenCalledWith(TEST_UID, "have")
    expect(result.count).toBe(1)
    expect(result.products[0]?.id).toBe("mine")
  })

  it("routes create_have_product without productId (force create)", async () => {
    vi.mocked(upsertHaveProduct).mockResolvedValue({
      ok: true,
      productId: "new1",
      created: true,
    })
    const h = createInventoryToolHandlers(TEST_UID)
    await h.create_have_product({
      name: "Case",
      brand: "Spigen",
      website: "https://www.spigen.com",
      priceBought: 18.39,
      productId: "should_be_cleared",
    })
    expect(upsertHaveProduct).toHaveBeenCalledWith(
      TEST_UID,
      expect.objectContaining({ productId: undefined, name: "Case" })
    )
  })

  it("requires productId or matchQuery for update_have_product", async () => {
    const h = createInventoryToolHandlers(TEST_UID)
    await expect(h.update_have_product({ notes: "x" })).resolves.toEqual({
      ok: false,
      error: "productId or matchQuery is required for update_have_product",
    })
    expect(upsertHaveProduct).not.toHaveBeenCalled()
  })
})
