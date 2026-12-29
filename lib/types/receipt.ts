import { Product } from "./product"
import type { GroceryCategory } from "@/lib/utils/grocery-categories"

export const RECEIPT_SCHEMA_VERSION = 3

export type ReceiptKind = "inventory" | "grocery" | "household"

export interface ReceiptItem {
  id: string
  /** Required for inventory receipts; grocery lines use a stable `g:…` key */
  productId: string
  product?: Product // Optional populated product
  quantity: number
  /** Paid line total after discount (original currency on grocery receipts) */
  discountedPrice: number
  name?: string
  /** English translation of `name` when the till text is not English */
  nameEn?: string
  category?: GroceryCategory | string
  /** Shelf / list line total before discount, original currency */
  originalPrice?: number
  discountAmount?: number
  originalCurrency?: string
  homeCurrency?: string
  /** Home-currency paid line total */
  paidHome?: number
  /** Home-currency list line total */
  originalHome?: number
  discountHome?: number
  packSize?: number
  unit?: string
  brand?: string
  barcode?: string
  aliases?: string[]
  /** Reusable grocery catalogue document id */
  groceryProductId?: string
  thumbnailUrl?: string
  imageMatchConfidence?: number
  verificationStatus?: "unverified" | "representative" | "verified"
  originalPriceMinor?: number
  discountedPriceMinor?: number
  lineTotalMinor?: number
  discountAmountMinor?: number
  paidHomeMinor?: number
  subcategory?: string
  sourceLine?: number
  extractionConfidence?: number
  quantityUnknown?: boolean
  packSizeUnknown?: boolean
  reconciliationStatus?:
    | "extracted"
    | "linked"
    | "created"
    | "discount"
    | "needs_review"
    | "excluded"
  /** Paid line total after discount when qty is unknown */
  lineTotal?: number
  excludedReason?: string
  createdAt?: string
  updatedAt?: string
}

export interface Receipt {
  id?: string
  receiptNumber: string
  storeName: string
  /** Optional link to a saved store profile (`null` on PATCH clears the link) */
  storeId?: string | null
  /** Extra merchant details (e.g. from the receipt) */
  storeAddress?: string
  storeWebsite?: string
  receiptDate: string // ISO date string
  receiptDateUnknown?: boolean
  purchaseDate?: string
  deliveryDate?: string
  documentDate?: string
  receiptTime?: string
  items: ReceiptItem[]
  /** Home-currency total (GBP by default) for inventory and grocery receipts */
  totalAmount: number
  userId: string
  receiptImage?: string // Firebase Storage download URL
  receiptImageThumbnail?: string
  /** Original invoice (PDF) in Firebase Storage */
  receiptFile?: string
  /** `uploaded` only after the original bytes are stored */
  receiptImageStatus?: "missing" | "uploaded"
  paymentMethod?: string
  notes?: string
  tagIds?: string[]
  kind?: ReceiptKind
  schemaVersion?: number
  originalCurrency?: string
  homeCurrency?: string
  /** Home units per 1 original unit (e.g. GBP per DKK) */
  fxRate?: number
  fxDate?: string
  fxSource?: string
  /** Receipt total in the currency printed on the till receipt */
  totalOriginal?: number
  subtotalOriginal?: number
  discountOriginal?: number
  discountHome?: number
  vatOriginal?: number
  /** Refundable bottle/can deposit (pant). Not a grocery product. */
  depositOriginal?: number
  depositHome?: number
  totalOriginalMinor?: number
  totalHomeMinor?: number
  discountOriginalMinor?: number
  vatOriginalMinor?: number
  depositOriginalMinor?: number
  importFingerprint?: string
  processingStatus?:
    | "saved"
    | "extracted"
    | "partial"
    | "reconciled"
    | "needs_review"
  ocrConfidence?: number
  reconciliation?: {
    extractedItemCount: number
    linkedOrCreatedCount: number
    unresolvedCount: number
    lineTotalOriginal: number
    printedTotalOriginal: number | null
    differenceOriginal: number | null
    ocrConfidence: number | null
    processingStatus: string
  }
  lastAiUsage?: {
    provider: string
    modelId: string
    inputTokens: number
    outputTokens: number
    totalTokens: number
    durationMs: number
    estimatedCostUsd: number | null
    success: boolean
    cached: boolean
  }
  createdAt?: string
  updatedAt?: string
}

export function receiptKind(receipt: Pick<Receipt, "kind">): ReceiptKind {
  if (receipt.kind === "grocery" || receipt.kind === "household") return receipt.kind
  return "inventory"
}

export function isShoppingReceipt(receipt: Pick<Receipt, "kind">): boolean {
  const kind = receiptKind(receipt)
  return kind === "grocery" || kind === "household"
}
