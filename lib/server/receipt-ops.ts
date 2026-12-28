import "server-only"
import {
  getReceiptById,
  listReceiptsByUser,
  updateReceiptDoc,
} from "@/lib/server/repositories/receipts.repository"
import { prepareReceiptForSave } from "@/lib/server/groceries"
import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import { isShoppingReceipt } from "@/lib/types/receipt"
import { groceryPriceHistory } from "@/lib/utils/grocery-history"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"
import { validateReceipt } from "@/lib/validators/receipt.validator"

function publicReceipt(receipt: Receipt) {
  return {
    id: receipt.id,
    receiptNumber: receipt.receiptNumber,
    storeName: receipt.storeName,
    storeId: receipt.storeId ?? null,
    storeAddress: receipt.storeAddress ?? null,
    receiptDate: receipt.receiptDate || null,
    receiptDateUnknown: Boolean(receipt.receiptDateUnknown),
    purchaseDate: receipt.purchaseDate ?? null,
    deliveryDate: receipt.deliveryDate ?? null,
    documentDate: receipt.documentDate ?? null,
    receiptTime: receipt.receiptTime ?? null,
    createdAt: receipt.createdAt ?? null,
    updatedAt: receipt.updatedAt ?? null,
    kind: receipt.kind ?? "inventory",
    originalCurrency: receipt.originalCurrency ?? null,
    homeCurrency: receipt.homeCurrency ?? null,
    fxRate: receipt.fxRate ?? null,
    totalOriginal: receipt.totalOriginal ?? null,
    totalHome: receipt.totalAmount,
    discountOriginal: receipt.discountOriginal ?? null,
    vatOriginal: receipt.vatOriginal ?? null,
    depositOriginal: receipt.depositOriginal ?? null,
    paymentMethod: receipt.paymentMethod ?? null,
    receiptImageStatus: receipt.receiptImage
      ? "uploaded"
      : receipt.receiptImageStatus || "missing",
    totalOriginalMinor: receipt.totalOriginalMinor ?? null,
    notes: receipt.notes ?? null,
    receiptImage: receipt.receiptImage ?? null,
    receiptFile: receipt.receiptFile ?? null,
    processingStatus: receipt.processingStatus ?? null,
    ocrConfidence: receipt.ocrConfidence ?? null,
    reconciliation: receipt.reconciliation ?? reconcileReceipt(receipt),
    lastAiUsage: receipt.lastAiUsage ?? null,
    itemCount: receipt.items?.length ?? 0,
    items: receipt.items ?? [],
  }
}

export async function listReceiptsForUser(
  uid: string,
  input: {
    kind?: "all" | "inventory" | "grocery" | "household"
    query?: string
    from?: string
    to?: string
    limit?: number
    offset?: number
  } = {}
) {
  let receipts = await listReceiptsByUser(uid)
  if (input.kind && input.kind !== "all") {
    receipts = receipts.filter((r) => (r.kind || "inventory") === input.kind)
  }
  if (input.from) {
    receipts = receipts.filter((r) => (r.receiptDate || "") >= input.from!)
  }
  if (input.to) {
    receipts = receipts.filter((r) => (r.receiptDate || "") <= input.to!)
  }
  if (input.query?.trim()) {
    const q = input.query.trim().toLowerCase()
    receipts = receipts.filter((r) => {
      const hay = [
        r.receiptNumber,
        r.storeName,
        r.notes,
        ...(r.items || []).flatMap((item) => [
          item.name,
          item.nameEn,
          ...(item.aliases || []),
        ]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return hay.includes(q)
    })
  }
  const offset = Math.max(input.offset ?? 0, 0)
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100)
  const sliced = receipts.slice(offset, offset + limit)
  return {
    ok: true as const,
    count: sliced.length,
    totalMatched: receipts.length,
    receipts: sliced.map((r) => ({
      ...publicReceipt(r),
      items: undefined,
    })),
  }
}

export async function getReceiptForUser(uid: string, receiptId: string) {
  const receipt = await getReceiptById(receiptId)
  if (!receipt || receipt.userId !== uid) {
    return { ok: false as const, error: "Receipt not found" }
  }
  return { ok: true as const, receipt: publicReceipt(receipt) }
}

export async function getReceiptLineItems(uid: string, receiptId: string) {
  const result = await getReceiptForUser(uid, receiptId)
  if (!result.ok) return result
  return {
    ok: true as const,
    receiptId,
    items: result.receipt.items,
    reconciliation: result.receipt.reconciliation,
  }
}

export async function searchReceipts(
  uid: string,
  input: { query: string; kind?: "all" | "inventory" | "grocery" | "household" }
) {
  return listReceiptsForUser(uid, {
    query: input.query,
    kind: input.kind ?? "all",
    limit: 50,
  })
}

export async function reconcileReceiptForUser(uid: string, receiptId: string) {
  const receipt = await getReceiptById(receiptId)
  if (!receipt || receipt.userId !== uid) {
    return { ok: false as const, error: "Receipt not found" }
  }
  const reconciliation = reconcileReceipt(receipt)
  await updateReceiptDoc(receiptId, {
    reconciliation,
    processingStatus: reconciliation.processingStatus,
  })
  return { ok: true as const, receiptId, reconciliation }
}

export async function reprocessReceiptForUser(
  uid: string,
  input: { receiptId: string; dryRun?: boolean }
) {
  const receipt = await getReceiptById(input.receiptId)
  if (!receipt || receipt.userId !== uid) {
    return { ok: false as const, error: "Receipt not found" }
  }
  const prepared = await prepareReceiptForSave(uid, {
    ...receipt,
    userId: uid,
  })
  if (input.dryRun !== false) {
    return {
      ok: true as const,
      dryRun: true,
      receiptId: input.receiptId,
      itemCount: prepared.items.length,
      reconciliation: prepared.reconciliation,
      note: "Dry run only. Existing purchase records are unchanged.",
    }
  }
  const validation = validateReceipt(prepared)
  if (!validation.valid) {
    return { ok: false as const, error: validation.errors.join(", ") }
  }
  await updateReceiptDoc(input.receiptId, prepared as unknown as Record<string, unknown>)
  return {
    ok: true as const,
    dryRun: false,
    receiptId: input.receiptId,
    itemCount: prepared.items.length,
    createdDuplicates: false,
  }
}

export async function findUnprocessedReceipts(uid: string) {
  const receipts = await listReceiptsByUser(uid)
  const rows = receipts.filter((r) => {
    const hasFile = Boolean(r.receiptImage || r.receiptFile)
    const noItems = !r.items?.length
    const status = r.processingStatus
    return (
      noItems ||
      status === "saved" ||
      status === "partial" ||
      status === "needs_review" ||
      (hasFile && status !== "reconciled" && isShoppingReceipt(r) && !r.items?.length)
    )
  })
  return {
    ok: true as const,
    count: rows.length,
    receipts: rows.map((r) => ({
      id: r.id,
      storeName: r.storeName,
      receiptDate: r.receiptDate || null,
      itemCount: r.items?.length ?? 0,
      processingStatus: r.processingStatus || (r.items?.length ? "extracted" : "saved"),
      hasImage: Boolean(r.receiptImage || r.receiptFile),
    })),
  }
}

export async function updateReceiptLine(
  uid: string,
  input: {
    receiptId: string
    itemId: string
    name?: string
    nameEn?: string
    quantity?: number
    discountedPrice?: number
    category?: string
    reconciliationStatus?: ReceiptItem["reconciliationStatus"]
  }
) {
  const receipt = await getReceiptById(input.receiptId)
  if (!receipt || receipt.userId !== uid) {
    return { ok: false as const, error: "Receipt not found" }
  }
  const items = (receipt.items || []).map((item) => {
    if (item.id !== input.itemId) return item
    return {
      ...item,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
      ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
      ...(input.discountedPrice !== undefined
        ? { discountedPrice: input.discountedPrice }
        : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.reconciliationStatus
        ? { reconciliationStatus: input.reconciliationStatus }
        : {}),
    }
  })
  const prepared = await prepareReceiptForSave(uid, { ...receipt, items, userId: uid })
  await updateReceiptDoc(input.receiptId, prepared as unknown as Record<string, unknown>)
  return { ok: true as const, receiptId: input.receiptId, itemId: input.itemId }
}

export async function linkReceiptToProduct(
  uid: string,
  input: { receiptId: string; productId: string }
) {
  const receipt = await getReceiptById(input.receiptId)
  if (!receipt || receipt.userId !== uid) {
    return { ok: false as const, error: "Receipt not found" }
  }
  const { getProductById, updateProductDoc } = await import(
    "@/lib/server/repositories/products.repository"
  )
  const product = await getProductById(input.productId)
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  await updateProductDoc(input.productId, { receiptId: input.receiptId })
  return { ok: true as const, receiptId: input.receiptId, productId: input.productId }
}

export async function compareGroceryPrices(
  uid: string,
  input: { query: string }
) {
  const receipts = await listReceiptsByUser(uid)
  const history = groceryPriceHistory(receipts, { query: input.query, period: "all" })
  const byStore = new Map<string, { storeName: string; minPaid: number; lastDate: string }>()
  for (const point of history.points) {
    const current = byStore.get(point.storeName)
    if (!current || point.discountedPrice < current.minPaid) {
      byStore.set(point.storeName, {
        storeName: point.storeName,
        minPaid: point.discountedPrice,
        lastDate: point.receiptDate,
      })
    }
  }
  return {
    ok: true as const,
    query: input.query,
    cheapest: [...byStore.values()].sort((a, b) => a.minPaid - b.minPaid),
    points: history.points,
    note: "Historical till prices only.",
  }
}

export async function auditGroceryReceipts(uid: string) {
  const receipts = (await listReceiptsByUser(uid)).filter(isShoppingReceipt)
  const rows = receipts.map((receipt) => ({
    id: receipt.id,
    storeName: receipt.storeName,
    receiptDate: receipt.receiptDate || null,
    itemCount: receipt.items?.length ?? 0,
    reconciliation: reconcileReceipt(receipt),
  }))
  return {
    ok: true as const,
    count: rows.length,
    needsReview: rows.filter((r) => r.reconciliation.processingStatus === "needs_review")
      .length,
    unprocessed: rows.filter((r) => r.itemCount === 0).length,
    receipts: rows,
  }
}
