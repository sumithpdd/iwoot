import "server-only"
import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import { listStoresByUser } from "@/lib/server/repositories/stores.repository"
import { listBrandsByUser } from "@/lib/server/repositories/brands.repository"
import { listNotesByUser } from "@/lib/server/repositories/notes.repository"
import { listTagsByUser } from "@/lib/server/repositories/tags.repository"
import { enrichReceiptsWithCatalogueThumbs } from "@/lib/server/grocery-catalogue"
import {
  groceryPriceHistory,
  receiptMatchesGroceryQuery,
} from "@/lib/utils/grocery-history"
import { htmlToPlainText } from "@/lib/utils/html-plain-text"
import type { HaveProduct, Product } from "@/lib/types/product"

export type IwootEntityType =
  | "have"
  | "want"
  | "grocery"
  | "receipt"
  | "receipt_line"
  | "store"
  | "brand"
  | "warranty"
  | "research"
  | "listing"
  | "note"
  | "tag"
  | "specification"
  | "purchase"

export interface IwootSearchHit {
  entityType: IwootEntityType
  id: string
  title: string
  evidence: string
  date: string | null
  amount: number | null
  currency: string | null
  source: string | null
  thumbnailUrl?: string | null
}

const GROCERY_HINT =
  /\b(almonds?|mandler|cashew|cashewnødder|walnuts?|valnødder|nuts?|nødder|milk|mælk|grocery|groceries|receipt|føtex|fotex|købte|bought|shopping|butter|smør|eggs?|æg|cauliflower|blomkål|raspberr(?:y|ies)|hindbær)\b/i

function groceryIntent(query: string, entityTypes?: IwootEntityType[]): boolean {
  if (entityTypes?.length) {
    return entityTypes.every((t) =>
      ["grocery", "receipt", "receipt_line", "store"].includes(t)
    )
  }
  return GROCERY_HINT.test(query)
}

function productHay(p: Product): string {
  const specs = p.specifications
    ? Object.entries(p.specifications)
        .map(([k, v]) => `${k} ${v}`)
        .join(" ")
    : ""
  return [
    p.name,
    p.brand,
    p.model,
    p.sku,
    p.notes,
    p.notesPreview,
    htmlToPlainText(p.description || ""),
    specs,
    p.type === "have" ? (p as HaveProduct).purchaseLocation : "",
    p.type === "have" ? (p as HaveProduct).warrantyExpiry : "",
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
}

export async function searchIwoot(
  uid: string,
  input: {
    query: string
    entityTypes?: IwootEntityType[]
    limit?: number
    offset?: number
  }
) {
  const query = input.query.trim()
  if (!query) return { ok: false as const, error: "query is required" }
  const limit = Math.min(Math.max(input.limit ?? 40, 1), 100)
  const offset = Math.max(input.offset ?? 0, 0)
  const groceryOnly = groceryIntent(query, input.entityTypes)
  const types = new Set(
    input.entityTypes?.length
      ? input.entityTypes
      : groceryOnly
        ? (["grocery", "receipt", "receipt_line", "store"] as IwootEntityType[])
        : ([
            "have",
            "want",
            "grocery",
            "receipt",
            "receipt_line",
            "store",
            "brand",
            "warranty",
            "research",
            "listing",
            "note",
            "tag",
            "specification",
            "purchase",
          ] as IwootEntityType[])
  )

  const hits: IwootSearchHit[] = []
  const [products, receipts, stores, brands, notes, tags] = await Promise.all([
    listProductsByUser(uid),
    listReceiptsByUser(uid).then((rows) => enrichReceiptsWithCatalogueThumbs(uid, rows)),
    listStoresByUser(uid),
    listBrandsByUser(uid),
    listNotesByUser(uid).catch(() => []),
    listTagsByUser(uid).catch(() => []),
  ])
  const q = query.toLowerCase()

  if (!groceryOnly) {
    for (const p of products) {
      const hay = productHay(p)
      if (!hay.includes(q) && !q.split(/\s+/).every((t) => hay.includes(t))) {
        continue
      }
      if (p.type === "have" && types.has("have")) {
        hits.push({
          entityType: "have",
          id: p.id!,
          title: `${p.brand} ${p.name}`,
          evidence: p.model || p.sku || p.name,
          date: p.dateUnknown ? null : p.date || null,
          amount: p.priceBoughtUnknown ? null : p.priceBought,
          currency: "GBP",
          source: p.receiptId ?? null,
        })
      }
      if (p.type === "want" && types.has("want")) {
        hits.push({
          entityType: "want",
          id: p.id!,
          title: `${p.brand} ${p.name}`,
          evidence: p.researchSummary || p.name,
          date: p.dateUnknown ? null : p.date || null,
          amount: p.currentPrice ?? p.originalPrice,
          currency: "GBP",
          source: p.website,
        })
      }
      if (types.has("warranty") && p.type === "have" && p.warrantyExpiry) {
        if (`${p.brand} ${p.name} warranty`.toLowerCase().includes(q) || q.includes("warranty")) {
          hits.push({
            entityType: "warranty",
            id: p.id!,
            title: `${p.brand} ${p.name} warranty`,
            evidence: p.warrantyExpiry,
            date: p.warrantyExpiry,
            amount: null,
            currency: null,
            source: p.id!,
          })
        }
      }
      if (types.has("listing") && p.type === "have" && p.listingStatus === "selling") {
        hits.push({
          entityType: "listing",
          id: p.id!,
          title: `${p.brand} ${p.name}`,
          evidence: (p.listingPlatforms || []).join(", ") || "selling",
          date: p.updatedAt ?? null,
          amount: null,
          currency: null,
          source: p.id!,
        })
      }
      if (types.has("note") && p.notes?.toLowerCase().includes(q)) {
        hits.push({
          entityType: "note",
          id: p.id!,
          title: `${p.brand} ${p.name}`,
          evidence: p.notes.slice(0, 180),
          date: p.updatedAt ?? null,
          amount: null,
          currency: null,
          source: p.id!,
        })
      }
      if (types.has("purchase") && p.type === "have") {
        hits.push({
          entityType: "purchase",
          id: p.id!,
          title: `${p.brand} ${p.name} purchase`,
          evidence: p.purchaseLocation || p.receiptId || "purchase",
          date: p.dateUnknown ? null : p.date || null,
          amount: p.priceBoughtUnknown ? null : p.priceBought,
          currency: "GBP",
          source: p.receiptId ?? p.id!,
        })
      }
      if (types.has("specification") && p.specifications) {
        const specHay = Object.entries(p.specifications)
          .map(([k, v]) => `${k} ${v}`)
          .join(" ")
          .toLowerCase()
        if (specHay.includes(q)) {
          hits.push({
            entityType: "specification",
            id: p.id!,
            title: `${p.brand} ${p.name} specifications`,
            evidence: specHay.slice(0, 180),
            date: p.updatedAt ?? null,
            amount: null,
            currency: null,
            source: p.id!,
          })
        }
      }
      if (
        types.has("research") &&
        ((p.researchSummary || "").toLowerCase().includes(q) ||
          (p.researchLinks || []).some(
            (link) =>
              link.label.toLowerCase().includes(q) || link.url.toLowerCase().includes(q)
          ))
      ) {
        hits.push({
          entityType: "research",
          id: p.id!,
          title: `${p.brand} ${p.name}`,
          evidence: (p.researchSummary || p.researchLinks?.[0]?.label || "").slice(0, 180),
          date: p.updatedAt ?? null,
          amount: null,
          currency: null,
          source: p.id!,
        })
      }
    }

    if (types.has("note")) {
      for (const note of notes) {
        if (
          note.title.toLowerCase().includes(q) ||
          note.bodyMarkdown.toLowerCase().includes(q)
        ) {
          hits.push({
            entityType: "note",
            id: note.id!,
            title: note.title,
            evidence: note.bodyMarkdown.slice(0, 180),
            date: note.eventDate || note.createdAt || null,
            amount: null,
            currency: null,
            source: note.entityId,
          })
        }
      }
    }

    if (types.has("tag")) {
      for (const tag of tags) {
        if (
          tag.displayName.toLowerCase().includes(q) ||
          tag.slug.includes(q) ||
          (tag.description || "").toLowerCase().includes(q)
        ) {
          hits.push({
            entityType: "tag",
            id: tag.id!,
            title: tag.displayName,
            evidence: tag.description || tag.slug,
            date: tag.updatedAt ?? null,
            amount: null,
            currency: null,
            source: tag.id!,
          })
        }
      }
    }
  }

  if (types.has("grocery") || types.has("receipt_line")) {
    const history = groceryPriceHistory(receipts, { query, period: "all" })
    for (const point of history.points) {
      hits.push({
        entityType: "grocery",
        id: `${point.receiptId}:${point.itemName}`,
        title: point.itemNameEn || point.itemName,
        evidence: `${point.itemName}${point.itemNameEn ? ` / ${point.itemNameEn}` : ""} · receipt ${point.receiptNumber || point.receiptId}`,
        date: point.receiptDate,
        amount: point.discountedPrice,
        currency: point.originalCurrency,
        source: point.receiptNumber || point.receiptId,
        thumbnailUrl: point.thumbnailUrl ?? null,
      })
    }
  }

  if (types.has("receipt")) {
    for (const receipt of receipts) {
      if (receiptMatchesGroceryQuery(receipt, query)) {
        hits.push({
          entityType: "receipt",
          id: receipt.id!,
          title: `${receipt.storeName} ${receipt.receiptNumber}`,
          evidence: `${receipt.items?.length ?? 0} lines`,
          date: receipt.receiptDateUnknown ? null : receipt.receiptDate || null,
          amount: receipt.totalOriginal ?? receipt.totalAmount,
          currency: receipt.originalCurrency ?? receipt.homeCurrency ?? null,
          source: receipt.id!,
        })
      }
    }
  }

  if (types.has("store")) {
    for (const store of stores) {
      if (store.name.toLowerCase().includes(q)) {
        hits.push({
          entityType: "store",
          id: store.id!,
          title: store.name,
          evidence: store.address || store.name,
          date: null,
          amount: null,
          currency: null,
          source: store.id!,
        })
      }
    }
  }

  if (!groceryOnly && types.has("brand")) {
    for (const brand of brands) {
      if (brand.name.toLowerCase().includes(q)) {
        hits.push({
          entityType: "brand",
          id: brand.id!,
          title: brand.name,
          evidence: brand.website || brand.name,
          date: null,
          amount: null,
          currency: null,
          source: brand.id!,
        })
      }
    }
  }

  return {
    ok: true as const,
    query,
    groceryIntent: groceryOnly,
    count: Math.min(Math.max(hits.length - offset, 0), limit),
    totalMatched: hits.length,
    offset,
    limit,
    hits: hits.slice(offset, offset + limit),
  }
}
