import type { HaveProduct, Product } from "@/lib/types/product"
import { roundMoney } from "@/lib/utils/currency"

export interface PurchaseGroupSummary {
  purchaseGroupId: string
  productIds: string[]
  names: string[]
  purchaseGroupTotal: number | null
  allocatedSum: number
  tradeInCredit: number
  doubleCounted: boolean
}

function haveProducts(products: Product[]): HaveProduct[] {
  return products.filter((p): p is HaveProduct => p.type === "have")
}

/**
 * Spend for a have item: allocated bundle share when present, otherwise priceBought.
 * Group totals are never added on top of allocated line costs.
 */
export function haveItemSpend(product: HaveProduct): number {
  if (typeof product.allocatedCost === "number" && Number.isFinite(product.allocatedCost)) {
    return product.allocatedCost
  }
  if (product.priceBoughtUnknown) return 0
  return product.priceBought || 0
}

export function summarizePurchaseGroups(
  products: Product[]
): PurchaseGroupSummary[] {
  const groups = new Map<string, HaveProduct[]>()
  for (const product of haveProducts(products)) {
    const id = product.purchaseGroupId?.trim()
    if (!id) continue
    const list = groups.get(id) || []
    list.push(product)
    groups.set(id, list)
  }

  return [...groups.entries()].map(([purchaseGroupId, items]) => {
    const allocatedSum = roundMoney(
      items.reduce((sum, item) => sum + haveItemSpend(item), 0)
    )
    const totals = items
      .map((item) => item.purchaseGroupTotal)
      .filter((n): n is number => typeof n === "number")
    const purchaseGroupTotal = totals[0] ?? null
    const tradeInCredit = items.reduce(
      (sum, item) => sum + (item.tradeInCredit || 0),
      0
    )
    const naiveSum = roundMoney(
      items.reduce((sum, item) => sum + (item.priceBought || 0), 0)
    )
    const doubleCounted =
      purchaseGroupTotal != null &&
      items.every((item) => item.priceBought === purchaseGroupTotal) &&
      items.length > 1 &&
      naiveSum > purchaseGroupTotal + 0.01

    return {
      purchaseGroupId,
      productIds: items.map((item) => item.id!).filter(Boolean),
      names: items.map((item) => `${item.brand} ${item.name}`),
      purchaseGroupTotal,
      allocatedSum,
      tradeInCredit,
      doubleCounted,
    }
  })
}

export function totalHaveSpend(products: Product[]): number {
  const grouped = new Set<string>()
  let total = 0
  for (const product of haveProducts(products)) {
    const groupId = product.purchaseGroupId?.trim()
    if (groupId) {
      if (grouped.has(groupId)) continue
      grouped.add(groupId)
      const members = haveProducts(products).filter(
        (p) => p.purchaseGroupId === groupId
      )
      const groupTotal = members.find((p) => typeof p.purchaseGroupTotal === "number")
        ?.purchaseGroupTotal
      if (typeof groupTotal === "number") {
        total += groupTotal
        continue
      }
      total += members.reduce((sum, item) => sum + haveItemSpend(item), 0)
      continue
    }
    total += haveItemSpend(product)
  }
  return roundMoney(total)
}
