import { Product } from "./product"
import type { GroceryCategory } from "@/lib/utils/grocery-categories"

export const RECEIPT_SCHEMA_VERSION = 2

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
  items: ReceiptItem[]
  /** Home-currency total (GBP by default) for inventory and grocery receipts */
  totalAmount: number
  userId: string
  receiptImage?: string // Firebase Storage download URL
  /** Original invoice (PDF) in Firebase Storage */
  receiptFile?: string
  notes?: string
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
