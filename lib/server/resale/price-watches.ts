import "server-only"
import { randomUUID } from "crypto"
import {
  createPriceWatchDoc,
  listPriceWatchesByUser,
} from "@/lib/server/repositories/price-watches.repository"
import {
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import { PRICE_WATCH_SCHEMA_VERSION, type PriceWatchKind } from "@/lib/types/price-watch"
import type { PriceBenchmark, PriceStockStatus } from "@/lib/types/want-research"
import { cheapestAvailableDeal, isCurrentlyAvailableDeal } from "@/lib/utils/price-availability"
import { matchOwnedProduct } from "@/lib/utils/match-owned-product"

export async function listPriceHistory(
  uid: string,
  input: { productId?: string; query?: string }
) {
  const products = await listProductsByUser(uid)
  const product = input.productId
    ? products.find((row) => row.id === input.productId)
    : matchOwnedProduct(products, input.query || "")
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  const benchmarks = product.priceBenchmarks || []
  const available = benchmarks.filter(isCurrentlyAvailableDeal)
  const historicalOrUnavailable = benchmarks.filter((row) => !isCurrentlyAvailableDeal(row))
  return {
    ok: true as const,
    productId: product.id,
    name: `${product.brand} ${product.name}`,
    currentlyAvailable: available,
    historicalOrUnavailable,
    cheapestCurrentlyAvailable: cheapestAvailableDeal(benchmarks),
    note: "Out-of-stock, sold, historical, unverified, and conditional offers are excluded from currently available deals.",
  }
}

export async function recordStockStatus(
  uid: string,
  input: {
    productId?: string
    query?: string
    benchmarkId?: string
    stockStatus: PriceStockStatus
    verificationStatus?: PriceBenchmark["verificationStatus"]
    historical?: boolean
    lastCheckedIso?: string
  }
) {
  const products = await listProductsByUser(uid)
  const product = input.productId
    ? products.find((row) => row.id === input.productId)
    : matchOwnedProduct(products, input.query || "")
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  const benchmarks = [...(product.priceBenchmarks || [])]
  const index = input.benchmarkId
    ? benchmarks.findIndex((row) => row.id === input.benchmarkId)
    : benchmarks.length - 1
  if (index < 0 || !benchmarks[index]) {
    const row: PriceBenchmark = {
      id: randomUUID(),
      itemLabel: `${product.brand} ${product.name}`.trim(),
      venue: "unspecified",
      priceGbp: null,
      lastCheckedIso: input.lastCheckedIso || new Date().toISOString().slice(0, 10),
      stockStatus: input.stockStatus,
      verificationStatus: input.verificationStatus,
      historical: input.historical,
    }
    await updateProductDoc(product.id!, { priceBenchmarks: [...benchmarks, row] })
    return { ok: true as const, productId: product.id, benchmark: row }
  }
  const next = {
    ...benchmarks[index],
    stockStatus: input.stockStatus,
    verificationStatus: input.verificationStatus ?? benchmarks[index].verificationStatus,
    historical: input.historical ?? benchmarks[index].historical,
    lastCheckedIso: input.lastCheckedIso || new Date().toISOString().slice(0, 10),
  }
  benchmarks[index] = next
  await updateProductDoc(product.id!, { priceBenchmarks: benchmarks })
  return { ok: true as const, productId: product.id, benchmark: next }
}

export async function createPriceWatch(
  uid: string,
  input: {
    productId?: string
    query?: string
    retailer?: string
    url?: string
    targetPrice?: number
    currency?: string
    followUpDate?: string
    restockNotificationRequested?: boolean
    kind?: PriceWatchKind
    notes?: string
  }
) {
  const products = await listProductsByUser(uid)
  const product = input.productId
    ? await getProductById(input.productId)
    : matchOwnedProduct(products, input.query || "")
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  const kind = input.kind === "iwoot_managed" ? "iwoot_managed" : "user_requested"
  const id = await createPriceWatchDoc({
    ownerId: uid,
    schemaVersion: PRICE_WATCH_SCHEMA_VERSION,
    productId: product.id!,
    retailer: input.retailer,
    url: input.url,
    targetPrice: input.targetPrice,
    currency: input.currency || "GBP",
    followUpDate: input.followUpDate,
    restockNotificationRequested: Boolean(input.restockNotificationRequested),
    kind,
    notes: input.notes,
    active: true,
  })
  return {
    ok: true as const,
    watch: {
      id,
      productId: product.id,
      kind,
      restockNotificationRequested: Boolean(input.restockNotificationRequested),
      note:
        kind === "user_requested"
          ? "User-requested restock notification. IWOOT is not automatically watching this retailer."
          : "IWOOT-managed price watch.",
    },
  }
}

export async function listPriceWatches(
  uid: string,
  input: { productId?: string; activeOnly?: boolean } = {}
) {
  let watches = await listPriceWatchesByUser(uid)
  if (input.productId) watches = watches.filter((watch) => watch.productId === input.productId)
  if (input.activeOnly !== false) watches = watches.filter((watch) => watch.active)
  return { ok: true as const, count: watches.length, watches }
}
