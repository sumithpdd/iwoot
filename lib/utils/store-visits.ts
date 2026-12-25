import type { Receipt } from "@/lib/types/receipt"
import type { Store } from "@/lib/types/store"
import { isShoppingReceipt } from "@/lib/types/receipt"
import { roundMoney } from "@/lib/utils/currency"

export interface StoreVisit {
  receiptId: string
  receiptNumber: string
  receiptDate: string
  kind: string
  totalHome: number
  totalOriginal: number
  originalCurrency: string
  itemCount: number
}

export interface StoreInsight {
  storeId: string | null
  name: string
  address?: string
  website?: string
  visitCount: number
  lastVisit: string | null
  totalHome: number
  visits: StoreVisit[]
}

function storeKey(name: string): string {
  return name.trim().toLowerCase()
}

export function buildStoreInsights(stores: Store[], receipts: Receipt[]): StoreInsight[] {
  const shopping = receipts.filter(isShoppingReceipt)
  const byName = new Map<string, StoreInsight>()

  for (const store of stores) {
    byName.set(storeKey(store.name), {
      storeId: store.id ?? null,
      name: store.name,
      address: store.address,
      website: store.website,
      visitCount: 0,
      lastVisit: null,
      totalHome: 0,
      visits: [],
    })
  }

  for (const receipt of shopping) {
    const match =
      (receipt.storeId &&
        stores.find((s) => s.id === receipt.storeId)) ||
      stores.find((s) => storeKey(s.name) === storeKey(receipt.storeName))
    const name = match?.name || receipt.storeName
    const key = storeKey(name)
    const current = byName.get(key) ?? {
      storeId: match?.id ?? receipt.storeId ?? null,
      name,
      address: match?.address || receipt.storeAddress,
      website: match?.website || receipt.storeWebsite,
      visitCount: 0,
      lastVisit: null,
      totalHome: 0,
      visits: [],
    }
    current.visits.push({
      receiptId: receipt.id || "",
      receiptNumber: receipt.receiptNumber,
      receiptDate: receipt.receiptDate,
      kind: receipt.kind || "grocery",
      totalHome: receipt.totalAmount || 0,
      totalOriginal: receipt.totalOriginal ?? receipt.totalAmount ?? 0,
      originalCurrency: receipt.originalCurrency || receipt.homeCurrency || "GBP",
      itemCount: receipt.items?.length ?? 0,
    })
    current.visitCount += 1
    current.totalHome = roundMoney(current.totalHome + (receipt.totalAmount || 0))
    if (!current.lastVisit || receipt.receiptDate > current.lastVisit) {
      current.lastVisit = receipt.receiptDate
    }
    byName.set(key, current)
  }

  return [...byName.values()]
    .map((row) => ({
      ...row,
      visits: [...row.visits].sort((a, b) => b.receiptDate.localeCompare(a.receiptDate)),
    }))
    .sort((a, b) => b.visitCount - a.visitCount || a.name.localeCompare(b.name))
}
