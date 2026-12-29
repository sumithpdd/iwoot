import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import { isShoppingReceipt } from "@/lib/types/receipt"
import { roundMoney } from "@/lib/utils/currency"
import {
  grocerySearchNeedles,
  normalizeGroceryCategory,
  parseGroceryQueryDate,
  receiptDateMatchesQuery,
  tokenizeGroceryQuery,
} from "@/lib/utils/grocery-categories"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"

export type GroceryPeriod = "all" | "this_week" | "last_week" | "this_month" | "last_month"

export interface GroceryPricePoint {
  receiptId: string
  receiptDate: string
  storeName: string
  itemName: string
  itemNameEn?: string
  aliases?: string[]
  category: string
  receiptNumber?: string
  quantityUnknown?: boolean
  packSize?: number
  unit?: string
  quantity: number
  originalCurrency: string
  /** Unit shelf price in original currency */
  originalPrice: number
  /** Unit paid price in original currency */
  discountedPrice: number
  discountAmount: number
  homeCurrency: string
  /** Line paid total in home currency */
  paidHome: number
  /** Line shelf total in home currency */
  originalHome: number
  fxRate: number
  thumbnailUrl?: string
  groceryProductId?: string
  brand?: string
}

export interface GrocerySpendBucket {
  key: string
  label: string
  totalHome: number
  totalOriginal: number
  originalCurrency: string
  itemCount: number
  receiptCount: number
}

export interface GroceryHistoryResult {
  query: string
  period: GroceryPeriod
  homeCurrency: string
  points: GroceryPricePoint[]
  latest: GroceryPricePoint | null
  averagePaidHome: number | null
  minPaidHome: number | null
  maxPaidHome: number | null
}

function startOfUtcDay(iso: string): Date {
  const d = new Date(iso)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

/** Monday-start week in UTC. */
export function startOfUtcWeek(date: Date): Date {
  const day = date.getUTCDay()
  const diff = day === 0 ? 6 : day - 1
  return addUtcDays(startOfUtcDay(date.toISOString()), -diff)
}

export function periodRange(
  period: GroceryPeriod,
  now = new Date()
): { start?: Date; end?: Date } {
  const today = startOfUtcDay(now.toISOString())
  if (period === "all") return {}
  if (period === "this_week") {
    return { start: startOfUtcWeek(today), end: addUtcDays(startOfUtcWeek(today), 7) }
  }
  if (period === "last_week") {
    const thisWeek = startOfUtcWeek(today)
    return { start: addUtcDays(thisWeek, -7), end: thisWeek }
  }
  if (period === "this_month") {
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
    const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1))
    return { start, end }
  }
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1))
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
  return { start, end }
}

export function dateInPeriod(iso: string, period: GroceryPeriod, now = new Date()): boolean {
  const { start, end } = periodRange(period, now)
  if (!start || !end) return true
  const t = startOfUtcDay(iso).getTime()
  return t >= start.getTime() && t < end.getTime()
}

function itemName(item: ReceiptItem): string {
  return (item.name || item.product?.name || item.productId || "Item").trim()
}

export function toPricePoint(receipt: Receipt, item: ReceiptItem): GroceryPricePoint {
  const originalCurrency = item.originalCurrency || receipt.originalCurrency || receipt.homeCurrency || "GBP"
  const homeCurrency = item.homeCurrency || receipt.homeCurrency || "GBP"
  const fxRate = receipt.fxRate ?? 1
  const quantity = item.quantity || 1
  const discountedPrice = item.discountedPrice
  const originalPrice = item.originalPrice ?? discountedPrice
  const discountAmount =
    item.discountAmount ?? roundMoney(Math.max(0, (originalPrice - discountedPrice) * quantity))
  const paidHome = item.paidHome ?? roundMoney(discountedPrice * quantity * fxRate)
  const originalHome = item.originalHome ?? roundMoney(originalPrice * quantity * fxRate)
  return {
    receiptId: receipt.id || "",
    receiptDate: receipt.receiptDate,
    storeName: receipt.storeName,
    itemName: itemName(item),
    itemNameEn: translateGroceryItemName(itemName(item), item.nameEn),
    aliases: item.aliases,
    category: normalizeGroceryCategory(item.category, "other"),
    receiptNumber: receipt.receiptNumber,
    quantityUnknown: item.quantityUnknown,
    packSize: item.packSize,
    unit: item.unit,
    quantity,
    originalCurrency,
    originalPrice,
    discountedPrice,
    discountAmount,
    homeCurrency,
    paidHome,
    originalHome,
    fxRate,
    thumbnailUrl: item.thumbnailUrl,
    groceryProductId: item.groceryProductId,
    brand: item.brand,
  }
}

function foldStore(value: string): string {
  return value.toLowerCase().replace(/ø/g, "o").replace(/æ/g, "ae").replace(/å/g, "a")
}

function tokenNeedles(token: string): string[] {
  return grocerySearchNeedles(token)
}

function hayHasToken(hay: string, token: string): boolean {
  return tokenNeedles(token).some((needle) => hay.includes(needle))
}

export function groceryPointMatchesQuery(
  point: GroceryPricePoint,
  query: string
): boolean {
  const parsedDate = parseGroceryQueryDate(query)
  if (parsedDate && !receiptDateMatchesQuery(point.receiptDate, parsedDate)) {
    return false
  }
  const uniqueTokens = tokenizeGroceryQuery(query)
  if (uniqueTokens.length === 0) return Boolean(parsedDate)

  const itemHay =
    `${point.itemName} ${point.itemNameEn || ""} ${point.category} ${(point.aliases || []).join(" ")}`.toLowerCase()
  const storeHay = foldStore(point.storeName)
  const storeTokens = uniqueTokens.filter(
    (token) => storeHay.includes(foldStore(token)) || hayHasToken(storeHay, token)
  )
  const itemTokens = uniqueTokens.filter((token) => !storeTokens.includes(token))

  if (storeTokens.length && !storeTokens.every((token) => hayHasToken(storeHay, token) || storeHay.includes(foldStore(token)))) {
    return false
  }
  if (itemTokens.length === 0) return storeTokens.length > 0 || Boolean(parsedDate)
  const nutOnly =
    itemTokens.length === 1 &&
    (itemTokens[0] === "nuts" ||
      itemTokens[0] === "nut" ||
      itemTokens[0] === "nødder" ||
      itemTokens[0] === "nodder")
  if (nutOnly) {
    return grocerySearchNeedles("nuts").some((needle) => itemHay.includes(needle))
  }
  return itemTokens.every((token) => hayHasToken(itemHay, token) || point.category === token)
}

function matchesQuery(point: GroceryPricePoint, query: string): boolean {
  return groceryPointMatchesQuery(point, query)
}

export function receiptMatchesGroceryQuery(
  receipt: {
    storeName: string
    receiptNumber: string
    notes?: string
    receiptDate: string
    items?: Array<{ name?: string; nameEn?: string; aliases?: string[] }>
  },
  query: string
): boolean {
  const parsedDate = parseGroceryQueryDate(query)
  if (parsedDate && !receiptDateMatchesQuery(receipt.receiptDate, parsedDate)) {
    return false
  }
  const tokens = tokenizeGroceryQuery(query)
  if (!tokens.length) return Boolean(parsedDate) || `${receipt.storeName} ${receipt.receiptNumber}`.toLowerCase().includes(query.toLowerCase())
  const storeHay = foldStore(`${receipt.storeName} ${receipt.receiptNumber} ${receipt.notes || ""}`)
  const lineHay = (receipt.items || [])
    .map((item) => `${item.name || ""} ${item.nameEn || ""} ${(item.aliases || []).join(" ")}`)
    .join(" ")
    .toLowerCase()
  const storeTokens = tokens.filter((token) => hayHasToken(storeHay, token) || storeHay.includes(foldStore(token)))
  const itemTokens = tokens.filter((token) => !storeTokens.includes(token))
  if (storeTokens.length && itemTokens.length === 0) return true
  if (itemTokens.length && itemTokens.every((token) => hayHasToken(lineHay, token))) {
    return storeTokens.length === 0 || storeTokens.every((token) => hayHasToken(storeHay, token) || storeHay.includes(foldStore(token)))
  }
  return false
}

export function listShoppingReceipts(receipts: Receipt[]): Receipt[] {
  return receipts.filter(isShoppingReceipt)
}

export function groceryPriceHistory(
  receipts: Receipt[],
  options: {
    query?: string
    category?: string
    period?: GroceryPeriod
    homeCurrency?: string
    now?: Date
  } = {}
): GroceryHistoryResult {
  const period = options.period ?? "all"
  const category =
    options.category && options.category.trim().toLowerCase() !== "all"
      ? options.category
      : undefined
  const query = (options.query || "").trim()
  const homeCurrency = options.homeCurrency || "GBP"
  const points: GroceryPricePoint[] = []

  for (const receipt of listShoppingReceipts(receipts)) {
    if (!dateInPeriod(receipt.receiptDate, period, options.now)) continue
    for (const item of receipt.items || []) {
      const point = toPricePoint(receipt, item)
      if (category && point.category !== normalizeGroceryCategory(category)) {
        continue
      }
      if (query && !matchesQuery(point, query)) continue
      points.push(point)
    }
  }

  points.sort((a, b) => b.receiptDate.localeCompare(a.receiptDate))
  const paid = points.map((p) => p.paidHome)
  return {
    query,
    period,
    homeCurrency,
    points,
    latest: points[0] ?? null,
    averagePaidHome: paid.length
      ? roundMoney(paid.reduce((s, n) => s + n, 0) / paid.length)
      : null,
    minPaidHome: paid.length ? Math.min(...paid) : null,
    maxPaidHome: paid.length ? Math.max(...paid) : null,
  }
}

function weekKey(iso: string): string {
  const start = startOfUtcWeek(startOfUtcDay(iso))
  return start.toISOString().slice(0, 10)
}

export function groceryWeeklySpend(receipts: Receipt[]): GrocerySpendBucket[] {
  const map = new Map<string, GrocerySpendBucket>()
  for (const receipt of listShoppingReceipts(receipts)) {
    const key = weekKey(receipt.receiptDate)
    const current = map.get(key) ?? {
      key,
      label: `Week of ${key}`,
      totalHome: 0,
      totalOriginal: 0,
      originalCurrency: receipt.originalCurrency || receipt.homeCurrency || "GBP",
      itemCount: 0,
      receiptCount: 0,
    }
    current.totalHome = roundMoney(current.totalHome + (receipt.totalAmount || 0))
    current.totalOriginal = roundMoney(
      current.totalOriginal + (receipt.totalOriginal ?? receipt.totalAmount ?? 0)
    )
    current.itemCount += receipt.items?.length ?? 0
    current.receiptCount += 1
    map.set(key, current)
  }
  return [...map.values()].sort((a, b) => b.key.localeCompare(a.key))
}

export function groceryCategorySpend(receipts: Receipt[]): GrocerySpendBucket[] {
  const map = new Map<string, GrocerySpendBucket>()
  for (const receipt of listShoppingReceipts(receipts)) {
    const seen = new Set<string>()
    for (const item of receipt.items || []) {
      const point = toPricePoint(receipt, item)
      const current = map.get(point.category) ?? {
        key: point.category,
        label: point.category.replace(/_/g, " "),
        totalHome: 0,
        totalOriginal: 0,
        originalCurrency: point.originalCurrency,
        itemCount: 0,
        receiptCount: 0,
      }
      current.totalHome = roundMoney(current.totalHome + point.paidHome)
      current.totalOriginal = roundMoney(
        current.totalOriginal + point.discountedPrice * point.quantity
      )
      current.itemCount += 1
      if (!seen.has(point.category)) {
        current.receiptCount += 1
        seen.add(point.category)
      }
      map.set(point.category, current)
    }
  }
  return [...map.values()].sort((a, b) => b.totalHome - a.totalHome)
}

export function groceryItemSpend(receipts: Receipt[]): GrocerySpendBucket[] {
  const map = new Map<string, GrocerySpendBucket>()
  for (const receipt of listShoppingReceipts(receipts)) {
    for (const item of receipt.items || []) {
      const point = toPricePoint(receipt, item)
      const key = point.itemName.toLowerCase()
      const current = map.get(key) ?? {
        key,
        label: point.itemName,
        totalHome: 0,
        totalOriginal: 0,
        originalCurrency: point.originalCurrency,
        itemCount: 0,
        receiptCount: 0,
      }
      current.totalHome = roundMoney(current.totalHome + point.paidHome)
      current.totalOriginal = roundMoney(
        current.totalOriginal + point.discountedPrice * point.quantity
      )
      current.itemCount += point.quantity
      current.receiptCount += 1
      map.set(key, current)
    }
  }
  return [...map.values()].sort((a, b) => b.totalHome - a.totalHome)
}

export function parseGroceryPriceQuery(query: string): {
  itemQuery: string
  period: GroceryPeriod
} {
  const raw = query.trim()
  const lower = raw.toLowerCase()
  let period: GroceryPeriod = "all"
  if (/\blast week\b/.test(lower)) period = "last_week"
  else if (/\bthis week\b/.test(lower)) period = "this_week"
  else if (/\blast month\b/.test(lower)) period = "last_month"
  else if (/\bthis month\b/.test(lower)) period = "this_month"

  const itemQuery = raw
    .replace(
      /\b(what|was|were|the|price|of|did|i|pay|for|last|this|week|month|cost|buy|bought|on|my|grocery|trip|when|where|how|much|show|find)\b/gi,
      " "
    )
    .replace(/[?!.]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  return { itemQuery: itemQuery || raw, period }
}

export function summarizeGroceryHistory(result: GroceryHistoryResult): string {
  const label = result.query || "groceries"
  if (!result.points.length) {
    return `No ${label} purchases found for ${result.period.replace("_", " ")}.`
  }
  const latest = result.latest!
  const when = latest.receiptDate.slice(0, 10)
  return `${latest.itemName} last cost ${latest.paidHome.toFixed(2)} ${latest.homeCurrency} (${latest.discountedPrice.toFixed(2)} ${latest.originalCurrency} paid per unit) on ${when} at ${latest.storeName}. ${result.points.length} matching line${result.points.length === 1 ? "" : "s"} in this period; average paid ${result.averagePaidHome?.toFixed(2)} ${result.homeCurrency}.`
}
