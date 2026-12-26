import "server-only"
import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import { listStoresByUser } from "@/lib/server/repositories/stores.repository"
import { listBrandsByUser } from "@/lib/server/repositories/brands.repository"
import { groceryPriceHistory } from "@/lib/utils/grocery-history"
import { grocerySearchNeedles } from "@/lib/utils/grocery-categories"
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

export interface IwootSearchHit {
  entityType: IwootEntityType
  id: string
  title: string
  evidence: string
  date: string | null
  amount: number | null
  currency: string | null
  source: string | null
}

const GROCERY_HINT =
  /\b(almonds?|mandler|cashew|cashewnødder|nuts?|nødder|milk|mælk|grocery|groceries|receipt|føtex|fotex|købte|bought|shopping|butter|smør|eggs?|æg)\b/i

function groceryIntent(query: string, entityTypes?: IwootEntityType[]): boolean {
  if (entityTypes?.length) {
    return entityTypes.every((t) =>
      ["grocery", "receipt", "receipt_line", "store"].includes(t)
    )
  }
  return GROCERY_HINT.test(query)
}

function productHay(p: Product): string {
  return [
    p.name,
    p.brand,
    p.model,
    p.sku,
    p.notes,
    htmlToPlainText(p.description || ""),
    p.type === "have" ? (p as HaveProduct).purchaseLocation : "",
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
  }
) {
  const query = input.query.trim()
  if (!query) return { ok: false as const, error: "query is required" }
  const limit = Math.min(Math.max(input.limit ?? 40, 1), 100)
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
          ] as IwootEntityType[])
  )

  const hits: IwootSearchHit[] = []
  const [products, receipts, stores, brands] = await Promise.all([
    listProductsByUser(uid),
    listReceiptsByUser(uid),
    listStoresByUser(uid),
    listBrandsByUser(uid),
  ])

  if (!groceryOnly) {
    for (const p of products) {
      if (!productHay(p).includes(query.toLowerCase()) && !query.toLowerCase().split(/\s+/).every((t) => productHay(p).includes(t))) {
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
        if (`${p.brand} ${p.name} warranty`.toLowerCase().includes(query.toLowerCase()) || query.toLowerCase().includes("warranty")) {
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
      if (types.has("note") && p.notes?.toLowerCase().includes(query.toLowerCase())) {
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
      if (
        types.has("research") &&
        p.type === "want" &&
        (p.researchSummary || "").toLowerCase().includes(query.toLowerCase())
      ) {
        hits.push({
          entityType: "research",
          id: p.id!,
          title: `${p.brand} ${p.name}`,
          evidence: (p.researchSummary || "").slice(0, 180),
          date: p.updatedAt ?? null,
          amount: null,
          currency: null,
          source: p.id!,
        })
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
        evidence: `${point.itemName}${point.itemNameEn ? ` / ${point.itemNameEn}` : ""}`,
        date: point.receiptDate,
        amount: point.discountedPrice,
        currency: point.originalCurrency,
        source: point.receiptId,
      })
    }
  }

  if (types.has("receipt")) {
    const needles = grocerySearchNeedles(query)
    for (const receipt of receipts) {
      const hay = `${receipt.storeName} ${receipt.receiptNumber} ${receipt.notes || ""}`.toLowerCase()
      const lineHit = (receipt.items || []).some((item) => {
        const line = `${item.name || ""} ${item.nameEn || ""} ${(item.aliases || []).join(" ")}`.toLowerCase()
        return needles.some((n) => line.includes(n))
      })
      if (hay.includes(query.toLowerCase()) || lineHit) {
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
      if (store.name.toLowerCase().includes(query.toLowerCase())) {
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
      if (brand.name.toLowerCase().includes(query.toLowerCase())) {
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
    count: Math.min(hits.length, limit),
    totalMatched: hits.length,
    hits: hits.slice(0, limit),
  }
}
