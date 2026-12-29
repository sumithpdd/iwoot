import { apiRequest } from "@/lib/api/http"
import type { Receipt } from "@/lib/types/receipt"
import type { GroceryProduct } from "@/lib/types/grocery-product"
import type {
  GroceryHistoryResult,
  GroceryPeriod,
  GrocerySpendBucket,
} from "@/lib/utils/grocery-history"

import type { StoreInsight } from "@/lib/utils/store-visits"

export interface GroceryOverview {
  homeCurrency: string
  receipts: Receipt[]
  weekly: GrocerySpendBucket[]
  categories: GrocerySpendBucket[]
  items: GrocerySpendBucket[]
  shops: StoreInsight[]
}

export interface AiUsageClient {
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimatedCostUsd?: number | null
  durationMs?: number
  modelId?: string
  success?: boolean
}

export interface GroceryReceiptScanResult {
  answer: string
  draft: Receipt
  usage: AiUsageClient
}

export interface GroceryPriceAnswer {
  answer: string
  facts: unknown
  usage: AiUsageClient
}

export class GroceryService {
  static async getOverview(
    getToken: () => Promise<string | null>
  ): Promise<GroceryOverview> {
    return apiRequest<GroceryOverview>(getToken, "/api/groceries")
  }

  static async getHistory(
    getToken: () => Promise<string | null>,
    params: { q?: string; category?: string; period?: GroceryPeriod }
  ): Promise<GroceryHistoryResult> {
    const search = new URLSearchParams()
    if (params.q) search.set("q", params.q)
    if (params.category) search.set("category", params.category)
    if (params.period) search.set("period", params.period)
    const qs = search.toString()
    return apiRequest<GroceryHistoryResult>(
      getToken,
      `/api/groceries/history${qs ? `?${qs}` : ""}`
    )
  }

  static async askPrice(
    getToken: () => Promise<string | null>,
    query: string
  ): Promise<GroceryPriceAnswer> {
    return apiRequest<GroceryPriceAnswer>(getToken, "/api/ai/grocery-price", {
      method: "POST",
      body: JSON.stringify({ query }),
    })
  }

  static async fillMissingImages(
    getToken: () => Promise<string | null>,
    params?: { limit?: number; productId?: string }
  ): Promise<{
    ok: boolean
    processed: number
    remaining: number
    catalogueReceiptsUpdated: number
    results: Array<{ productId?: string; name?: string; stored?: boolean; matchType?: string | null }>
  }> {
    return apiRequest(getToken, "/api/groceries/products/images", {
      method: "POST",
      body: JSON.stringify(params ?? {}),
    })
  }

  static async searchProducts(
    getToken: () => Promise<string | null>,
    query?: string
  ): Promise<{ count: number; products: GroceryProduct[] }> {
    const qs = query ? `?q=${encodeURIComponent(query)}` : ""
    return apiRequest(getToken, `/api/groceries/products${qs}`)
  }

  static async scanReceipt(
    getToken: () => Promise<string | null>,
    file: File
  ): Promise<GroceryReceiptScanResult> {
    const form = new FormData()
    form.append("file", file)
    return apiRequest<GroceryReceiptScanResult>(getToken, "/api/ai/grocery-receipt", {
      method: "POST",
      body: form,
    })
  }
}
