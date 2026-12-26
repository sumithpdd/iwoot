import "server-only"
import { randomBytes } from "node:crypto"
import {
  getProductById,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import type {
  ProductHistoryEvent,
  ProductHistoryEventType,
  ProductHistoryEvidenceKind,
} from "@/lib/types/product"

export async function getProductHistory(uid: string, productId: string) {
  const product = await getProductById(productId)
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  return {
    ok: true as const,
    productId,
    purchaseDate: product.dateUnknown ? null : product.date || null,
    createdAt: product.createdAt ?? null,
    updatedAt: product.updatedAt ?? null,
    warrantyExpiry: product.type === "have" ? product.warrantyExpiry ?? null : null,
    events: product.historyEvents ?? [],
    notes: product.notes ?? null,
  }
}

export async function appendProductHistoryEvent(
  uid: string,
  input: {
    productId: string
    type: ProductHistoryEventType
    summary: string
    source?: string
    evidenceKind?: ProductHistoryEvidenceKind
    at?: string
    attachmentIds?: string[]
  }
) {
  const product = await getProductById(input.productId)
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  const event: ProductHistoryEvent = {
    id: `evt_${randomBytes(6).toString("hex")}`,
    type: input.type,
    at: input.at || new Date().toISOString(),
    source: input.source || "user",
    summary: input.summary.trim(),
    evidenceKind: input.evidenceKind || "user_note",
    attachmentIds: input.attachmentIds,
  }
  const events = [...(product.historyEvents || []), event]
  await updateProductDoc(input.productId, { historyEvents: events })
  return { ok: true as const, productId: input.productId, event }
}

export async function updateProductPurchaseDetails(
  uid: string,
  input: {
    productId: string
    date?: string
    dateUnknown?: boolean
    purchaseLocation?: string
    receiptId?: string
    purchaseGroupId?: string
    allocatedCost?: number
    purchaseGroupTotal?: number
    tradeInCredit?: number
    warrantyExpiry?: string
    warrantyRegistered?: boolean
    warrantyReminderDate?: string
  }
) {
  const product = await getProductById(input.productId)
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  const patch: Record<string, unknown> = {}
  if (input.dateUnknown) {
    patch.dateUnknown = true
    patch.date = ""
  } else if (input.date) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(input.date)) {
      return { ok: false as const, error: "date must be YYYY-MM-DD" }
    }
    patch.date = input.date.slice(0, 10)
    patch.dateUnknown = false
  }
  for (const key of [
    "purchaseLocation",
    "receiptId",
    "purchaseGroupId",
    "allocatedCost",
    "purchaseGroupTotal",
    "tradeInCredit",
    "warrantyExpiry",
    "warrantyRegistered",
    "warrantyReminderDate",
  ] as const) {
    if (input[key] !== undefined) patch[key] = input[key]
  }
  if (!Object.keys(patch).length) {
    return { ok: false as const, error: "No purchase fields to update" }
  }
  await updateProductDoc(input.productId, patch)
  return { ok: true as const, productId: input.productId, changedFields: Object.keys(patch) }
}
