import type {
  BuyingPlanStep,
  BuyingStage,
  HaveDisposition,
  PriceBenchmark,
  ResearchLink,
  ResearchVisit,
} from "@/lib/types/want-research"

export type ProductType = "want" | "have"

/** Resale / listing lifecycle for “I have” items */
export type ListingStatus = "not_listed" | "selling" | "sold"

export type {
  BuyingPlanStep,
  BuyingStage,
  HaveDisposition,
  PriceBenchmark,
  ResearchLink,
  ResearchVisit,
}

export type ProductMediaCategory =
  | "product_photo"
  | "personal_photo"
  | "packaging"
  | "accessories"
  | "serial_label"
  | "receipt"
  | "invoice"
  | "warranty"
  | "contract"
  | "condition_evidence"
  | "defect"
  | "lifestyle"
  | "ai_enhanced"
  | "resale_photo"
  | "other"

export type ProductMediaVisibility = "private" | "public"

/** One product photo/document preview; legacy docs may still store plain URL strings. */
export interface ProductImageEntry {
  url: string
  tags?: string[]
  id?: string
  mediaCategory?: ProductMediaCategory
  description?: string
  isPrimary?: boolean
  mimeType?: string
  originalName?: string
  uploadedAt?: string
  visibility?: ProductMediaVisibility
  source?: string
  checksum?: string
  sizeBytes?: number
  /** Original remote URL when the file was imported into Storage */
  sourceUrl?: string
  width?: number
  height?: number
  /** Browser-sized card thumbnail generated at upload time */
  thumbnailUrl?: string
  /** Original HEIC (or other) bytes retained after preview conversion */
  originalUrl?: string
  originalMimeType?: string
}

export type ProductHistoryEventType =
  | "researched"
  | "price_checked"
  | "purchased"
  | "invoice_attached"
  | "delivered"
  | "setup_completed"
  | "warranty_registered"
  | "maintenance"
  | "listed_for_sale"
  | "offer_received"
  | "sold"
  | "traded_in"
  | "returned"
  | "note"
  | "ai_extracted"

export type ProductHistoryEvidenceKind =
  | "fact"
  | "user_note"
  | "research"
  | "recommendation"
  | "ai_extracted"

export interface ProductHistoryEvent {
  id: string
  type: ProductHistoryEventType
  at: string
  source: string
  summary: string
  evidenceKind: ProductHistoryEvidenceKind
  attachmentIds?: string[]
}

export type ProductRelationType =
  | "accessory_for"
  | "compatible_with"
  | "part_of_bundle"
  | "replacement_for"
  | "replaced_by"
  | "trade_in_for"

export type ProductRelationship = {
  productId: string
  relation: ProductRelationType
  notes?: string
}

/** Purchase / ownership lifecycle (separate from resale listingStatus). */
export type OwnershipStatus =
  | "researching"
  | "shortlisted"
  | "ordered"
  | "dispatched"
  | "delivered"
  | "owned"
  | "return_pending"
  | "returned"
  | "trade_in_pending"
  | "traded_in"
  | "sold"
  | "archived"

/** Bump when a stored product document shape breaks (additive fields do not require a bump). */
export const PRODUCT_SCHEMA_VERSION = 1

export interface BaseProduct {
  id?: string
  /** Stored document schema version (see PRODUCT_SCHEMA_VERSION). */
  schemaVersion?: number
  name: string
  brand: string
  /** Optional link to a `brands` profile (same pattern as `storeId` for stores) */
  brandId?: string | null
  website: string
  originalPrice: number
  /** Purchase or listing date (from the form). Empty when `dateUnknown`. */
  date: string // ISO date string
  /** True when the purchase/listing date is not known. Never default this to today. */
  dateUnknown?: boolean
  userId: string
  createdAt?: string
  updatedAt?: string
  /** Set by API from signed-in user when the row is created */
  createdByEmail?: string
  /** Set by API from signed-in user on each update */
  updatedByEmail?: string
  // Extended attributes
  /** Rich text (HTML); sanitized when rendered */
  description?: string
  category?: string
  /** Image URLs with optional per-image tags (legacy: array of URL strings). */
  images?: ProductImageEntry[]

  specifications?: Record<string, string> // Key-value pairs for specs
  model?: string
  sku?: string
  color?: string
  size?: string
  condition?: string
  notes?: string
  /** Exact copy of notes before structured-note migration. Never rewritten. */
  notesLegacySnapshot?: string
  /** Short card preview of the latest structured or legacy note. */
  notesPreview?: string
  /** Physical unit serial / IMEI when known */
  serialNumber?: string
  /** Free-form tags (search / filters) */
  tags?: string[]
  /** User-scoped tag document ids */
  tagIds?: string[]
  /** Alternatives share a group so budgets do not add every option */
  alternativeGroupId?: string
  /** Wanted unit may reuse another product's catalogue photo */
  catalogueImageProductId?: string
  catalogueImageProvenance?: string
  /** Soft-archive without deleting history */
  archived?: boolean
  archivedAt?: string
  ownershipStatus?: OwnershipStatus
  orderReference?: string
  purchaseUrl?: string
  retailer?: string
  relatedProducts?: ProductRelationship[]
  /** Documents stored as media entries with receipt/invoice categories, plus optional receiptId */
  documents?: ProductImageEntry[]
  historyEvents?: ProductHistoryEvent[]
}

export interface WantProduct extends BaseProduct {
  type: "want"
  currentPrice?: number
  priceHistory?: PriceHistory[]
  targetPrice?: number // Desired price to buy at
  /** Looking → shortlisted → ready → ordered → bought */
  buyingStage?: BuyingStage
  /** Optional group (e.g. “Orlando Apple trip” basket) */
  wantBasketId?: string | null
  researchVisits?: ResearchVisit[]
  priceBenchmarks?: PriceBenchmark[]
  researchLinks?: ResearchLink[]
  buyingPlanSteps?: BuyingPlanStep[]
  /** Free-form buying plan / research summary (plain or markdown) */
  researchSummary?: string
}

export interface HaveProduct extends BaseProduct {
  type: "have"
  /** Actual device purchase price; may be 0 when `priceBoughtUnknown` */
  priceBought: number
  /** True when handset/device price is not verified (e.g. mobile contract) */
  priceBoughtUnknown?: boolean
  priceHistory?: PriceHistory[]
  /** Saved store profile (see /api/stores); `null` on PATCH clears */
  storeId?: string | null
  purchaseLocation?: string
  warrantyExpiry?: string
  warrantyRegistered?: boolean
  warrantyReminderDate?: string
  warrantyDocumentIds?: string[]
  receiptId?: string // Link to receipt if purchased with receipt
  /** Shared invoice / order for multi-item purchases */
  purchaseGroupId?: string
  /** This unit's share of the invoice total */
  allocatedCost?: number
  /** Invoice total for the purchase group (stored on each member for display) */
  purchaseGroupTotal?: number
  tradeInCredit?: number
  /** Where the item is or was listed (marketplaces, classifieds, etc.) */
  listingPlatforms?: string[]
  /** not_listed → selling → sold */
  listingStatus?: ListingStatus
  /** kept | selling | sold | gifted | recycled */
  disposition?: HaveDisposition
  /** ISO date string when the item sold */
  soldAt?: string
  /** Free text: platform or buyer channel when sold */
  soldWhere?: string
  /** Preserved from want when converted */
  convertedFromWantId?: string
  researchVisits?: ResearchVisit[]
  priceBenchmarks?: PriceBenchmark[]
  researchLinks?: ResearchLink[]
  researchSummary?: string
  /** @deprecated Old UI — prefer `listingStatus` + `listingPlatforms` */
  isSelling?: boolean
  /** @deprecated Old UI — prefer `listingPlatforms` */
  sellingOn?: string
}

export interface PriceHistory {
  price: number
  date: string
  website: string
  notes?: string
}

export type Product = WantProduct | HaveProduct

export interface User {
  id: string
  email: string
  displayName?: string
  role: "user" | "admin"
  createdAt: string
}

