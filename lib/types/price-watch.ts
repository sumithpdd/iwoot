export const PRICE_WATCH_SCHEMA_VERSION = 1

export type PriceWatchKind = "user_requested" | "iwoot_managed"

export type StockStatus =
  | "in_stock"
  | "out_of_stock"
  | "unknown"
  | "preorder"

export interface PriceWatch {
  id?: string
  ownerId: string
  schemaVersion: number
  productId: string
  retailer?: string
  url?: string
  targetPrice?: number
  currency?: string
  followUpDate?: string
  restockNotificationRequested: boolean
  kind: PriceWatchKind
  notes?: string
  createdAt?: string
  updatedAt?: string
  active: boolean
}
