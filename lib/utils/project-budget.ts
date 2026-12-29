import type { HaveProduct, Product, WantProduct } from "@/lib/types/product"
import type { PriceBenchmark } from "@/lib/types/want-research"
import {
  cheapestAvailableDeal,
  offerUnavailabilityReason,
} from "@/lib/utils/price-availability"

export type BudgetOfferKind =
  | "currently_available"
  | "out_of_stock"
  | "conditional"
  | "historical"
  | "unverified"
  | "unknown"
  | "owned_historical"
  | "resale_estimate"

export interface ProjectBudgetLine {
  productId: string
  name: string
  role: "owned" | "planned" | "alternative" | "for_sale" | "accessory"
  amount: number | null
  counted: boolean
  note: string
  priceBasis: "current_price" | "target_price" | "original_price" | "purchase_price" | "resale_estimate" | "allocated_cost" | null
  offerKind: BudgetOfferKind
  matchingVenue: string | null
  currentlyAvailablePrice: number | null
}

export interface SelectedAlternative {
  groupId: string
  productId: string
  name: string
  amount: number | null
  buyingStage: string | null
  offerKind: BudgetOfferKind
  reason: string
  otherShortlisted: string[]
}

export interface ProjectBudget {
  grossUpgradeCost: number
  estimatedResaleProceeds: number
  netUpgradeCost: number
  uncountedAlternativeTotal: number
  lines: ProjectBudgetLine[]
  selectedAlternatives: SelectedAlternative[]
  assumptions: string[]
  labels: {
    gross: string
    resale: string
    net: string
  }
}

function money(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function productName(product: Product): string {
  return `${product.brand} ${product.name}`.trim()
}

function matchingBenchmark(
  product: WantProduct,
  amount: number | null
): PriceBenchmark | null {
  if (amount == null) return null
  return (
    (product.priceBenchmarks || []).find(
      (benchmark) => money(benchmark.finalVerifiedPrice ?? benchmark.priceGbp) === amount
    ) || null
  )
}

function offerKindForWant(product: WantProduct, amount: number | null): {
  offerKind: BudgetOfferKind
  matchingVenue: string | null
  currentlyAvailablePrice: number | null
} {
  const available = cheapestAvailableDeal(product.priceBenchmarks)
  const match = matchingBenchmark(product, amount)
  const reason = match ? offerUnavailabilityReason(match) : null
  let offerKind: BudgetOfferKind = "unknown"
  if (reason === "out of stock") offerKind = "out_of_stock"
  else if (reason === "conditional discount") offerKind = "conditional"
  else if (reason === "historical") offerKind = "historical"
  else if (reason === "unverified" || reason === "sold") offerKind = "unverified"
  else if (match && !reason) offerKind = "currently_available"
  else if (!match && available) offerKind = "currently_available"
  return {
    offerKind,
    matchingVenue: match?.venue ?? available?.venue ?? null,
    currentlyAvailablePrice: money(available?.finalVerifiedPrice ?? available?.priceGbp),
  }
}

function wantAmount(product: WantProduct): {
  amount: number | null
  priceBasis: ProjectBudgetLine["priceBasis"]
} {
  if (money(product.currentPrice) != null) {
    return { amount: money(product.currentPrice), priceBasis: "current_price" }
  }
  if (money(product.targetPrice) != null) {
    return { amount: money(product.targetPrice), priceBasis: "target_price" }
  }
  return { amount: money(product.originalPrice), priceBasis: "original_price" }
}

function offerNote(kind: BudgetOfferKind, venue: string | null, available: number | null): string {
  if (kind === "out_of_stock") {
    return `Current price is out of stock${venue ? ` at ${venue}` : ""}; not a current deal`
  }
  if (kind === "conditional") {
    return `Current price is a conditional or account-specific offer${venue ? ` at ${venue}` : ""}${
      available != null ? `; public currently available price £${available.toFixed(2)}` : ""
    }`
  }
  if (kind === "historical") return "Current price is historical and is not a current deal"
  if (kind === "unverified") return "Current price is unverified or sold and is not a current deal"
  if (kind === "currently_available") {
    return venue ? `Current price matches a currently available offer at ${venue}` : "Current price treated as currently available"
  }
  return "No matching verified benchmark; amount is the stored current or target price"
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

function preferredWant(wants: WantProduct[]): WantProduct | undefined {
  const ranked = [...wants].sort((a, b) => productName(a).localeCompare(productName(b)))
  return (
    ranked.find((item) => item.buyingStage === "ready_to_buy") ||
    ranked.find((item) => item.buyingStage === "shortlisted") ||
    ranked[0]
  )
}

export function estimateProjectBudget(products: Product[]): ProjectBudget {
  const lines: ProjectBudgetLine[] = []
  const groups = new Map<string, Product[]>()
  const ungrouped: Product[] = []
  const selectedAlternatives: SelectedAlternative[] = []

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
    const { amount, priceBasis } = wantAmount(product)
    const offer = offerKindForWant(product, amount)
    if (counted && amount != null) gross += amount
    if (!counted && amount != null) uncounted += amount
    const countedNote = counted
      ? "Counted once in the gross upgrade estimate"
      : "Alternative option; excluded from the combined budget"
    lines.push({
      productId: product.id || product.name,
      name: productName(product),
      role,
      amount,
      counted,
      note: `${countedNote}. ${offerNote(offer.offerKind, offer.matchingVenue, offer.currentlyAvailablePrice)}`,
      priceBasis,
      offerKind: offer.offerKind,
      matchingVenue: offer.matchingVenue,
      currentlyAvailablePrice: offer.currentlyAvailablePrice,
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
          name: productName(have),
          role: "owned",
          amount: money(have.allocatedCost ?? have.priceBought),
          counted: false,
          note: "Purchase-group member already counted via allocated cost on another line",
          priceBasis: have.allocatedCost != null ? "allocated_cost" : "purchase_price",
          offerKind: "owned_historical",
          matchingVenue: null,
          currentlyAvailablePrice: null,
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
      name: productName(have),
      role: sale != null ? "for_sale" : "owned",
      amount: sale ?? money(have.priceBoughtUnknown ? null : have.priceBought),
      counted: false,
      note:
        sale != null
          ? "Estimated resale proceeds, not a purchase cost"
          : "Owned item; purchase cost is historical and not added to the upgrade budget",
      priceBasis: sale != null ? "resale_estimate" : "purchase_price",
      offerKind: sale != null ? "resale_estimate" : "owned_historical",
      matchingVenue: null,
      currentlyAvailablePrice: null,
    })
  }

  for (const [groupId, members] of groups) {
    const wants = members.filter((item): item is WantProduct => item.type === "want")
    const preferred = preferredWant(wants)
    if (preferred) {
      const { amount } = wantAmount(preferred)
      const offer = offerKindForWant(preferred, amount)
      const otherShortlisted = wants
        .filter(
          (item) =>
            item.id !== preferred.id &&
            (item.buyingStage === "shortlisted" || item.buyingStage === "ready_to_buy")
        )
        .map(productName)
      selectedAlternatives.push({
        groupId,
        productId: preferred.id || preferred.name,
        name: productName(preferred),
        amount,
        buyingStage: preferred.buyingStage ?? null,
        offerKind: offer.offerKind,
        reason:
          preferred.buyingStage === "ready_to_buy" || preferred.buyingStage === "shortlisted"
            ? `Selected because buying stage is ${preferred.buyingStage}${
                otherShortlisted.length
                  ? `; also shortlisted: ${otherShortlisted.join(", ")}`
                  : ""
              }`
            : "Selected as the first alternative in name order because none are shortlisted",
        otherShortlisted,
      })
    }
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
          name: productName(have),
          role: sale != null ? "for_sale" : "owned",
          amount: sale,
          counted: false,
          note: "Owned alternative context; not added to planned purchase totals",
          priceBasis: sale != null ? "resale_estimate" : null,
          offerKind: sale != null ? "resale_estimate" : "owned_historical",
          matchingVenue: null,
          currentlyAvailablePrice: null,
        })
      }
    }
  }

  const assumptions = [
    "Gross uses counted planned and selected-alternative current prices, falling back to target or original price.",
    "Owned purchase costs are historical and are excluded from the gross upgrade estimate.",
    "Items marked for sale contribute estimated resale proceeds only; net is hypothetical.",
    "Only one product in each alternative group is counted.",
    "Out-of-stock, historical, unverified, and conditional prices stay labelled and are not treated as current deals.",
    ...selectedAlternatives.map(
      (item) =>
        `${item.name} is the selected alternative at £${item.amount?.toFixed(2) ?? "—"} (${item.offerKind.replace(/_/g, " ")}). ${item.reason}.`
    ),
    ...lines
      .filter((line) => line.counted && ["out_of_stock", "conditional", "historical", "unverified"].includes(line.offerKind))
      .map((line) => `${line.name} counted amount £${line.amount?.toFixed(2) ?? "—"} is ${line.offerKind.replace(/_/g, " ")}.`),
  ]

  return {
    grossUpgradeCost: Math.round(gross * 100) / 100,
    estimatedResaleProceeds: Math.round(resale * 100) / 100,
    netUpgradeCost: Math.round((gross - resale) * 100) / 100,
    uncountedAlternativeTotal: Math.round(uncounted * 100) / 100,
    lines,
    selectedAlternatives,
    assumptions,
    labels: {
      gross: "Gross upgrade estimate from counted planned purchases only",
      resale: "Estimated resale proceeds from items marked for sale",
      net: "Net estimate after hypothetical or listed resale; not a confirmed quote",
    },
  }
}
