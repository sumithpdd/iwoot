export const GROCERY_PRODUCT_SCHEMA_VERSION = 1

export type GroceryImageMatchType = "exact" | "representative"
export type GroceryVerificationStatus = "unverified" | "representative" | "verified"

export interface GroceryImageReference {
  id: string
  url: string
  thumbnailUrl?: string
  source?: string
  sourceUrl?: string
  matchType: GroceryImageMatchType
  confidence?: number
  verificationStatus: GroceryVerificationStatus
  createdAt?: string
}

export interface GroceryLocalisedNames {
  da?: string
  en?: string
}

export interface GroceryProduct {
  id?: string
  userId: string
  schemaVersion: number
  key: string
  name: string
  nameEn?: string
  localisedNames?: GroceryLocalisedNames
  brand?: string
  barcode?: string
  packSize?: number
  unit?: string
  category?: string
  aliases?: string[]
  thumbnailUrl?: string
  imageReferences?: GroceryImageReference[]
  imageMatchConfidence?: number
  verificationStatus?: GroceryVerificationStatus
  lastPurchasedAt?: string
  lastRetailer?: string
  purchaseCount?: number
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
