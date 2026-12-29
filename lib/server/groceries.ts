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
import { toMinorUnits } from "@/lib/utils/money-minor"
import { groceryProductKey, groceryReceiptFingerprint } from "@/lib/utils/grocery-product-key"
import { enrichReceiptsWithCatalogueThumbs } from "@/lib/server/grocery-catalogue"
import { parseEuropeanDecimal } from "@/lib/utils/european-decimal"
import {
  grocerySearchNeedles,
  normalizeGroceryCategory,
} from "@/lib/utils/grocery-categories"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"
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

export { groceryProductKey }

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
  const dateForFx = (receipt.fxDate || receipt.receiptDate || "").slice(0, 10)

  let fxRate = receipt.fxRate
  let fxSource = receipt.fxSource
  if (!fxRate || fxRate <= 0) {
    if (dateForFx) {
      const quote = await fetchFxRate({
        date: dateForFx,
        from: originalCurrency,
        to: homeCurrency,
      })
      fxRate = quote.rate
      fxSource = quote.source
    } else {
      fxRate = 1
      fxSource = "unknown-date"
    }
  }

  const items: ReceiptItem[] = receipt.items.map((item, index) => {
    const name = (item.name || item.productId || `Item ${index + 1}`).trim()
    const quantityUnknown = item.quantityUnknown === true
    const quantity = quantityUnknown ? item.quantity || 1 : item.quantity || 1
    const discountedPrice =
      parseEuropeanDecimal(item.discountedPrice) ?? item.discountedPrice
    const originalPrice =
      parseEuropeanDecimal(item.originalPrice) ??
      item.originalPrice ??
      discountedPrice
    const lineTotal =
      parseEuropeanDecimal(item.lineTotal) ??
      roundMoney(discountedPrice * quantity)
    const discountAmount = roundMoney(
      Math.max(0, (originalPrice - discountedPrice) * quantity)
    )
    const paidHome = convertAmount(lineTotal, fxRate)
    const nameEn = translateGroceryItemName(name, item.nameEn)
    const aliases = [
      ...new Set(
        [...(item.aliases || []), name, nameEn, ...grocerySearchNeedles(nameEn)]
          .map((a) => a.trim())
          .filter(Boolean)
          .slice(0, 24)
      ),
    ]
    return {
      ...item,
      id: item.id || String(index + 1),
      productId: item.productId?.trim() || groceryProductKey(name),
      name,
      nameEn,
      aliases,
      category: normalizeGroceryCategory(item.category, "other"),
      quantity,
      quantityUnknown: quantityUnknown || undefined,
      originalPrice,
      discountedPrice,
      lineTotal,
      discountAmount,
      originalCurrency,
      homeCurrency,
      paidHome,
      originalHome: convertAmount(originalPrice * quantity, fxRate),
      discountHome: convertAmount(discountAmount, fxRate),
      originalPriceMinor: toMinorUnits(originalPrice),
      discountedPriceMinor: toMinorUnits(discountedPrice),
      lineTotalMinor: toMinorUnits(lineTotal),
      discountAmountMinor: toMinorUnits(discountAmount),
      paidHomeMinor: toMinorUnits(paidHome),
      sourceLine: item.sourceLine ?? index + 1,
      reconciliationStatus: item.reconciliationStatus || "created",
    }
  })

  const linePaidOriginal = roundMoney(
    items.reduce((sum, item) => sum + (item.lineTotal ?? item.discountedPrice * item.quantity), 0)
  )
  const lineListOriginal = roundMoney(
    items.reduce(
      (sum, item) => sum + (item.originalPrice ?? item.discountedPrice) * item.quantity,
      0
    )
  )
  const depositOriginal =
    parseEuropeanDecimal(receipt.depositOriginal) ?? receipt.depositOriginal ?? 0
  const totalOriginal =
    parseEuropeanDecimal(receipt.totalOriginal) ??
    receipt.totalOriginal ??
    roundMoney(linePaidOriginal + depositOriginal)
  const discountOriginal =
    receipt.discountOriginal ?? roundMoney(Math.max(0, lineListOriginal - linePaidOriginal))
  const vatOriginal =
    parseEuropeanDecimal(receipt.vatOriginal) ?? receipt.vatOriginal

  const receiptDate = (receipt.receiptDate || "").trim()
  const receiptDateUnknown =
    receipt.receiptDateUnknown === true || !receiptDate

  const prepared = {
    ...receipt,
    kind: receiptKind(receipt),
    storeId,
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    originalCurrency,
    homeCurrency,
    fxRate,
    fxDate: dateForFx || undefined,
    fxSource,
    items,
    receiptDate,
    receiptDateUnknown: receiptDateUnknown || undefined,
    totalOriginal,
    subtotalOriginal: receipt.subtotalOriginal ?? lineListOriginal,
    discountOriginal,
    discountHome: convertAmount(discountOriginal, fxRate),
    vatOriginal,
    depositOriginal: depositOriginal || undefined,
    depositHome: depositOriginal ? convertAmount(depositOriginal, fxRate) : undefined,
    totalOriginalMinor: toMinorUnits(totalOriginal),
    totalHomeMinor: toMinorUnits(convertAmount(totalOriginal, fxRate)),
    discountOriginalMinor: toMinorUnits(discountOriginal),
    vatOriginalMinor:
      typeof vatOriginal === "number" ? toMinorUnits(vatOriginal) : undefined,
    depositOriginalMinor: depositOriginal ? toMinorUnits(depositOriginal) : undefined,
    totalAmount: convertAmount(totalOriginal, fxRate),
    paymentMethod: receipt.paymentMethod?.trim() || undefined,
    receiptImageStatus: receipt.receiptImage
      ? ("uploaded" as const)
      : ("missing" as const),
    importFingerprint: groceryReceiptFingerprint({
      storeName: receipt.storeName,
      receiptNumber: receipt.receiptNumber,
      receiptDate,
      totalOriginalMinor: toMinorUnits(totalOriginal),
    }),
    purchaseDate: receipt.purchaseDate || (receiptDateUnknown ? undefined : receiptDate),
    documentDate: receipt.documentDate || (receiptDateUnknown ? undefined : receiptDate),
  }

  const reconciliation = reconcileReceipt(prepared)
  return {
    ...prepared,
    reconciliation,
    processingStatus:
      receipt.processingStatus ||
      (items.length ? reconciliation.processingStatus : "saved"),
  }
}

export async function groceryOverview(uid: string) {
  const [settings, receipts, stores] = await Promise.all([
    getUserSettings(uid),
    listReceiptsByUser(uid),
    listStoresByUser(uid),
  ])
  const shopping = await enrichReceiptsWithCatalogueThumbs(
    uid,
    receipts.filter(isShoppingReceipt)
  )
  return {
    homeCurrency: settings.homeCurrency,
    receipts: shopping,
    weekly: groceryWeeklySpend(shopping),
    categories: groceryCategorySpend(shopping),
    items: groceryItemSpend(shopping),
    shops: buildStoreInsights(stores, receipts),
  }
}

export async function searchGroceryPurchases(
  uid: string,
  options: { query?: string; category?: string; period?: GroceryPeriod; storeName?: string }
) {
  const history = await groceryHistoryForUser(uid, options)
  const store = options.storeName?.trim().toLowerCase()
  const points = store
    ? history.points.filter((p) => p.storeName.toLowerCase().includes(store))
    : history.points
  return {
    ...history,
    points,
    latest: points[0] ?? null,
    note: "Historical purchases only. This does not prove the item is still in the kitchen.",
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
  return groceryPriceHistory(await enrichReceiptsWithCatalogueThumbs(uid, receipts), {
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
