import "server-only"
import { fetchFxRate } from "@/lib/server/fx/frankfurter"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import {
  createStoreDoc,
  findStoreByNameForUser,
  listStoresByUser,
} from "@/lib/server/repositories/stores.repository"
import {
  getUserSettings,
  upsertUserSettings,
} from "@/lib/server/repositories/user-settings.repository"
import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import {
  RECEIPT_SCHEMA_VERSION,
  isShoppingReceipt,
  receiptKind,
} from "@/lib/types/receipt"
import type { UserSettings } from "@/lib/types/user-settings"
import { convertAmount, normalizeCurrencyCode, roundMoney } from "@/lib/utils/currency"
import { normalizeGroceryCategory } from "@/lib/utils/grocery-categories"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"
import { buildStoreInsights } from "@/lib/utils/store-visits"
import {
  groceryCategorySpend,
  groceryItemSpend,
  groceryPriceHistory,
  groceryWeeklySpend,
  parseGroceryPriceQuery,
  summarizeGroceryHistory,
  type GroceryPeriod,
} from "@/lib/utils/grocery-history"

function groceryProductKey(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9æøå]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
  return `g:${slug || "item"}`
}

export async function readUserSettings(uid: string): Promise<UserSettings> {
  return getUserSettings(uid)
}

export async function saveUserSettings(
  uid: string,
  homeCurrency: string
): Promise<UserSettings> {
  return upsertUserSettings(uid, {
    homeCurrency: normalizeCurrencyCode(homeCurrency),
  })
}

async function ensureShoppingStore(
  uid: string,
  receipt: Omit<Receipt, "id" | "createdAt" | "updatedAt">,
  persistStore: boolean
): Promise<string | undefined> {
  const name = receipt.storeName?.trim()
  if (!name) return receipt.storeId || undefined
  const existing = await findStoreByNameForUser(uid, name)
  if (existing?.id) return existing.id
  if (!persistStore) return undefined
  const payload: {
    userId: string
    name: string
    address?: string
    website?: string
  } = { userId: uid, name }
  if (receipt.storeAddress?.trim()) payload.address = receipt.storeAddress.trim()
  if (receipt.storeWebsite?.trim()) payload.website = receipt.storeWebsite.trim()
  return createStoreDoc(payload)
}

export async function prepareReceiptForSave(
  uid: string,
  receipt: Omit<Receipt, "id" | "createdAt" | "updatedAt">,
  options?: { persistStore?: boolean }
): Promise<Omit<Receipt, "id" | "createdAt" | "updatedAt">> {
  if (!isShoppingReceipt(receipt)) {
    return {
      ...receipt,
      kind: receipt.kind ?? "inventory",
    }
  }

  const storeId =
    receipt.storeId ||
    (await ensureShoppingStore(uid, receipt, options?.persistStore !== false))

  const settings = await getUserSettings(uid)
  const homeCurrency = normalizeCurrencyCode(
    receipt.homeCurrency || settings.homeCurrency
  )
  const originalCurrency = normalizeCurrencyCode(
    receipt.originalCurrency || homeCurrency,
    homeCurrency
  )
  const fxDate = (receipt.fxDate || receipt.receiptDate).slice(0, 10)

  let fxRate = receipt.fxRate
  let fxSource = receipt.fxSource
  if (!fxRate || fxRate <= 0) {
    const quote = await fetchFxRate({
      date: fxDate,
      from: originalCurrency,
      to: homeCurrency,
    })
    fxRate = quote.rate
    fxSource = quote.source
  }

  const items: ReceiptItem[] = receipt.items.map((item, index) => {
    const name = (item.name || item.productId || `Item ${index + 1}`).trim()
    const quantity = item.quantity || 1
    const discountedPrice = item.discountedPrice
    const originalPrice = item.originalPrice ?? discountedPrice
    const discountAmount = roundMoney(Math.max(0, (originalPrice - discountedPrice) * quantity))
    return {
      ...item,
      id: item.id || String(index + 1),
      productId: item.productId?.trim() || groceryProductKey(name),
      name,
      nameEn: translateGroceryItemName(name, item.nameEn),
      category: normalizeGroceryCategory(item.category, "other"),
      quantity,
      originalPrice,
      discountedPrice,
      discountAmount,
      originalCurrency,
      homeCurrency,
      paidHome: convertAmount(discountedPrice * quantity, fxRate),
      originalHome: convertAmount(originalPrice * quantity, fxRate),
      discountHome: convertAmount(discountAmount, fxRate),
    }
  })

  const linePaidOriginal = roundMoney(
    items.reduce((sum, item) => sum + item.discountedPrice * item.quantity, 0)
  )
  const lineListOriginal = roundMoney(
    items.reduce(
      (sum, item) => sum + (item.originalPrice ?? item.discountedPrice) * item.quantity,
      0
    )
  )
  const totalOriginal = receipt.totalOriginal ?? linePaidOriginal
  const discountOriginal =
    receipt.discountOriginal ?? roundMoney(Math.max(0, lineListOriginal - linePaidOriginal))

  return {
    ...receipt,
    kind: receiptKind(receipt),
    storeId,
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    originalCurrency,
    homeCurrency,
    fxRate,
    fxDate,
    fxSource,
    items,
    totalOriginal,
    subtotalOriginal: receipt.subtotalOriginal ?? lineListOriginal,
    discountOriginal,
    discountHome: convertAmount(discountOriginal, fxRate),
    totalAmount: convertAmount(totalOriginal, fxRate),
  }
}

export async function groceryOverview(uid: string) {
  const [settings, receipts, stores] = await Promise.all([
    getUserSettings(uid),
    listReceiptsByUser(uid),
    listStoresByUser(uid),
  ])
  const shopping = receipts.filter(isShoppingReceipt)
  return {
    homeCurrency: settings.homeCurrency,
    receipts: shopping,
    weekly: groceryWeeklySpend(shopping),
    categories: groceryCategorySpend(shopping),
    items: groceryItemSpend(shopping),
    shops: buildStoreInsights(stores, receipts),
  }
}

export async function groceryHistoryForUser(
  uid: string,
  options: { query?: string; category?: string; period?: GroceryPeriod }
) {
  const [settings, receipts] = await Promise.all([
    getUserSettings(uid),
    listReceiptsByUser(uid),
  ])
  return groceryPriceHistory(receipts, {
    ...options,
    homeCurrency: settings.homeCurrency,
  })
}

export async function grocerySpendSummary(uid: string) {
  const overview = await groceryOverview(uid)
  const thisWeek = groceryPriceHistory(overview.receipts, {
    period: "this_week",
    homeCurrency: overview.homeCurrency,
  })
  const thisMonth = groceryPriceHistory(overview.receipts, {
    period: "this_month",
    homeCurrency: overview.homeCurrency,
  })
  return {
    homeCurrency: overview.homeCurrency,
    receiptCount: overview.receipts.length,
    thisWeekHome: thisWeek.points.reduce((s, p) => s + p.paidHome, 0),
    thisMonthHome: thisMonth.points.reduce((s, p) => s + p.paidHome, 0),
    weekly: overview.weekly,
    categories: overview.categories.slice(0, 12),
  }
}

export async function answerGroceryPriceQuery(uid: string, query: string) {
  const parsed = parseGroceryPriceQuery(query)
  const history = await groceryHistoryForUser(uid, {
    query: parsed.itemQuery,
    period: parsed.period,
  })
  return {
    query,
    parsed,
    history,
    summary: summarizeGroceryHistory(history),
  }
}
