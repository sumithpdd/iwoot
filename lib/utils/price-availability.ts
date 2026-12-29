import type { PriceBenchmark } from "@/lib/types/want-research"

function offerText(benchmark: PriceBenchmark): string {
  return `${benchmark.itemLabel || ""} ${benchmark.notes || ""} ${benchmark.specification || ""}`.toLowerCase()
}

export function offerUnavailabilityReason(benchmark: PriceBenchmark): string | null {
  const text = offerText(benchmark)
  if (benchmark.stockStatus === "out_of_stock") return "out of stock"
  if (/\bout of stock\b|\boos\b|not currently purchasable|showed out of stock/.test(text)) {
    return "out of stock"
  }
  if (/\b(sold|sold out)\b|listing marked sold/.test(text)) return "sold"
  if (benchmark.historical) return "historical"
  if (benchmark.verificationStatus === "historical") return "historical"
  if (benchmark.verificationStatus === "unverified") return "unverified"
  if (benchmark.verificationStatus === "conditional") return "conditional discount"
  if (benchmark.condition === "unverified") return "unverified"
  if (
    /\bhistorical\b|\bunverified\b|not verified|open-box unused/.test(text) &&
    !/\bin stock\b/.test(text)
  ) {
    return "unverified"
  }
  if (
    /selected bundles only|account-specific|confirm at checkout|conditional discount|trade-in|subject to eligibility/.test(
      text
    )
  ) {
    return "conditional discount"
  }
  if (benchmark.stockStatus && benchmark.stockStatus !== "in_stock") {
    return benchmark.stockStatus
  }
  return null
}

export function isCurrentlyAvailableDeal(benchmark: PriceBenchmark): boolean {
  return offerUnavailabilityReason(benchmark) === null
}

export function cheapestAvailableDeal(
  benchmarks: PriceBenchmark[] | undefined
): PriceBenchmark | null {
  const available = (benchmarks || []).filter(isCurrentlyAvailableDeal)
  if (!available.length) return null
  return [...available].sort((a, b) => {
    const left = a.finalVerifiedPrice ?? a.priceGbp ?? Number.POSITIVE_INFINITY
    const right = b.finalVerifiedPrice ?? b.priceGbp ?? Number.POSITIVE_INFINITY
    return left - right
  })[0]
}

export function stockLabel(benchmark: PriceBenchmark): string {
  if (benchmark.stockStatus === "in_stock") return "in stock"
  if (benchmark.stockStatus === "out_of_stock") return "out of stock"
  if (benchmark.stockStatus === "preorder") return "preorder"
  if (benchmark.stockStatus === "unknown") return "stock unknown"
  const reason = offerUnavailabilityReason(benchmark)
  return reason || "stock unknown"
}
