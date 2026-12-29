import type { HaveProduct, Product, WantProduct } from "@/lib/types/product"

export interface ProjectBudgetLine {
  productId: string
  name: string
  role: "owned" | "planned" | "alternative" | "for_sale" | "accessory"
  amount: number | null
  counted: boolean
  note: string
}

export interface ProjectBudget {
  grossUpgradeCost: number
  estimatedResaleProceeds: number
  netUpgradeCost: number
  uncountedAlternativeTotal: number
  lines: ProjectBudgetLine[]
  labels: {
    gross: string
    resale: string
    net: string
  }
}

function money(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

export function withInferredTvAlternatives(products: Product[]): Product[] {
  const tvs = products.filter((product) => {
    if (product.type !== "want" || product.alternativeGroupId) return false
    const hay = `${product.brand} ${product.name} ${product.model || ""} ${product.size || ""}`
    return /\b(tv|bravia|oled|qned|neo qled|qn\d)/i.test(hay) && /\b75\b/.test(hay)
  })
  if (tvs.length < 2) return products
  const ids = new Set(tvs.map((product) => product.id))
  return products.map((product) =>
    ids.has(product.id) ? { ...product, alternativeGroupId: "inferred-tv-75" } : product
  )
}

export function estimateProjectBudget(products: Product[]): ProjectBudget {
  const lines: ProjectBudgetLine[] = []
  const groups = new Map<string, Product[]>()
  const ungrouped: Product[] = []

  for (const product of products) {
    if (product.alternativeGroupId) {
      const list = groups.get(product.alternativeGroupId) || []
      list.push(product)
      groups.set(product.alternativeGroupId, list)
    } else {
      ungrouped.push(product)
    }
  }

  let gross = 0
  let resale = 0
  let uncounted = 0
  const seenPurchaseGroups = new Set<string>()

  const addWant = (product: WantProduct, counted: boolean, role: ProjectBudgetLine["role"]) => {
    const amount = money(product.currentPrice ?? product.targetPrice ?? product.originalPrice)
    if (counted && amount != null) gross += amount
    if (!counted && amount != null) uncounted += amount
    lines.push({
      productId: product.id || product.name,
      name: `${product.brand} ${product.name}`.trim(),
      role,
      amount,
      counted,
      note: counted
        ? "Counted once in the gross upgrade estimate"
        : "Alternative option; excluded from the combined budget",
    })
  }

  for (const product of ungrouped) {
    if (product.type === "want") {
      addWant(product, true, product.relatedProducts?.some((rel) => rel.relation === "accessory_for") ? "accessory" : "planned")
      continue
    }
    const have = product as HaveProduct
    if (have.purchaseGroupId) {
      if (seenPurchaseGroups.has(have.purchaseGroupId)) {
        lines.push({
          productId: have.id || have.name,
          name: `${have.brand} ${have.name}`.trim(),
          role: "owned",
          amount: money(have.allocatedCost ?? have.priceBought),
          counted: false,
          note: "Purchase-group member already counted via allocated cost on another line",
        })
        continue
      }
      seenPurchaseGroups.add(have.purchaseGroupId)
    }
    const sale =
      have.listingStatus === "selling" || have.disposition === "selling"
        ? money(
            (have as HaveProduct & { targetPrice?: number; currentPrice?: number }).targetPrice ??
              (have as HaveProduct & { currentPrice?: number }).currentPrice ??
              have.originalPrice
          )
        : null
    if (sale != null) resale += sale
    lines.push({
      productId: have.id || have.name,
      name: `${have.brand} ${have.name}`.trim(),
      role: sale != null ? "for_sale" : "owned",
      amount: sale ?? money(have.priceBoughtUnknown ? null : have.priceBought),
      counted: false,
      note:
        sale != null
          ? "Estimated resale proceeds, not a purchase cost"
          : "Owned item; purchase cost is historical and not added to the upgrade budget",
    })
  }

  for (const [, members] of groups) {
    const wants = members.filter((item): item is WantProduct => item.type === "want")
    const preferred =
      wants.find((item) => item.buyingStage === "shortlisted" || item.buyingStage === "ready_to_buy") ||
      wants[0]
    for (const product of members) {
      if (product.type === "want") {
        addWant(product, preferred?.id === product.id, "alternative")
      } else {
        const have = product as HaveProduct
        const sale =
          have.listingStatus === "selling" || have.disposition === "selling"
            ? money(
                (have as HaveProduct & { targetPrice?: number; currentPrice?: number }).targetPrice ??
                  (have as HaveProduct & { currentPrice?: number }).currentPrice
              )
            : null
        if (sale != null) resale += sale
        lines.push({
          productId: have.id || have.name,
          name: `${have.brand} ${have.name}`.trim(),
          role: sale != null ? "for_sale" : "owned",
          amount: sale,
          counted: false,
          note: "Owned alternative context; not added to planned purchase totals",
        })
      }
    }
  }

  return {
    grossUpgradeCost: Math.round(gross * 100) / 100,
    estimatedResaleProceeds: Math.round(resale * 100) / 100,
    netUpgradeCost: Math.round((gross - resale) * 100) / 100,
    uncountedAlternativeTotal: Math.round(uncounted * 100) / 100,
    lines,
    labels: {
      gross: "Gross upgrade estimate from counted planned purchases only",
      resale: "Estimated resale proceeds from items marked for sale",
      net: "Net estimate after hypothetical or listed resale; not a confirmed quote",
    },
  }
}
