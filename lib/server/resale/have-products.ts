/**
 * Create / update “I have” products via MCP / chat (no want → have conversion required).
 */

import {
  createProductDoc,
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import type {
  HaveProduct,
  ListingStatus,
  OwnershipStatus,
} from "@/lib/types/product"
import type { HaveDisposition } from "@/lib/types/want-research"
import { isAbsoluteUrl } from "@/lib/utils/http-url"
import { matchOwnedProduct } from "@/lib/utils/match-owned-product"
import { pickDefined } from "@/lib/utils/firestore-sanitize"

const LISTING = new Set<ListingStatus>(["not_listed", "selling", "sold"])
const DISPOSITION = new Set<HaveDisposition>([
  "kept",
  "selling",
  "sold",
  "gifted",
  "recycled",
])
const OWNERSHIP = new Set<OwnershipStatus>([
  "researching",
  "shortlisted",
  "ordered",
  "dispatched",
  "delivered",
  "owned",
  "return_pending",
  "returned",
  "trade_in_pending",
  "traded_in",
  "sold",
  "archived",
])

export type UpsertHaveProductInput = {
  productId?: string
  /** Fuzzy match existing have when productId omitted (idempotent update) */
  matchQuery?: string
  name?: string
  brand?: string
  website?: string
  /** Actual purchase price (required on create unless priceBoughtUnknown) */
  priceBought?: number
  /** When true, create without inventing a handset price (stores priceBought=0) */
  priceBoughtUnknown?: boolean
  originalPrice?: number
  /** Purchase / ownership date (ISO date). Distinct from createdAt. */
  date?: string
  model?: string
  sku?: string
  color?: string
  size?: string
  category?: string
  condition?: string
  notes?: string
  description?: string
  purchaseLocation?: string
  storeId?: string | null
  brandId?: string | null
  ensureBrand?: boolean
  brandWebsite?: string
  warrantyExpiry?: string
  serialNumber?: string
  listingStatus?: ListingStatus
  listingPlatforms?: string[]
  disposition?: HaveDisposition
  soldAt?: string
  soldWhere?: string
  specifications?: Record<string, string>
  imageUrls?: string[]
  dateUnknown?: boolean
  purchaseGroupId?: string
  allocatedCost?: number
  purchaseGroupTotal?: number
  tradeInCredit?: number
  warrantyRegistered?: boolean
  warrantyReminderDate?: string
  ownershipStatus?: OwnershipStatus
  orderReference?: string
  purchaseUrl?: string
  retailer?: string
  tags?: string[]
  /** When true (default), refuse create if a near-duplicate have exists */
  rejectDuplicate?: boolean
}

function normalizeDate(raw?: string): { date: string; dateUnknown: boolean } {
  if (raw && /^\d{4}-\d{2}-\d{2}/.test(raw.trim())) {
    return { date: raw.trim().slice(0, 10), dateUnknown: false }
  }
  return { date: "", dateUnknown: true }
}

export async function upsertHaveProduct(
  uid: string,
  input: UpsertHaveProductInput
): Promise<
  | {
      ok: true
      productId: string
      created: boolean
      brandId?: string | null
      imagesAttached?: number
      duplicateOf?: string
    }
  | { ok: false; error: string }
> {
  if (input.listingStatus && !LISTING.has(input.listingStatus)) {
    return { ok: false, error: "invalid listingStatus" }
  }
  if (input.disposition && !DISPOSITION.has(input.disposition)) {
    return { ok: false, error: "invalid disposition" }
  }
  if (input.ownershipStatus && !OWNERSHIP.has(input.ownershipStatus)) {
    return { ok: false, error: "invalid ownershipStatus" }
  }
  if (input.website !== undefined && input.website !== "" && !isAbsoluteUrl(input.website)) {
    return { ok: false, error: "website must be a valid URL" }
  }
  if (
    input.priceBought !== undefined &&
    !input.priceBoughtUnknown &&
    (!Number.isFinite(input.priceBought) || input.priceBought <= 0)
  ) {
    return { ok: false, error: "priceBought must be greater than 0" }
  }

  const description =
    typeof input.description === "string" ? input.description.trim() : undefined

  let productId = input.productId?.trim() || ""
  if (!productId && input.matchQuery?.trim()) {
    const products = await listProductsByUser(uid, "have")
    const match = matchOwnedProduct(products, input.matchQuery)
    if (match?.id) productId = match.id
  }

  const resolvingBrand =
    input.brand?.trim() ||
    (productId ? (await getProductById(productId))?.brand : "") ||
    ""

  let brandId: string | null | undefined = input.brandId
  if (brandId) {
    const { getBrandById } = await import(
      "@/lib/server/repositories/brands.repository"
    )
    const b = await getBrandById(brandId)
    if (!b || b.userId !== uid) return { ok: false, error: "brandId not found" }
  } else if (input.ensureBrand !== false && resolvingBrand) {
    const { ensureBrandId } = await import("@/lib/server/resale/brands")
    brandId = await ensureBrandId(uid, resolvingBrand, {
      website: input.brandWebsite || input.website,
    })
  }

  if (productId) {
    const existing = await getProductById(productId)
    if (!existing || existing.userId !== uid || existing.type !== "have") {
      return { ok: false, error: "Have product not found" }
    }

    const patch = pickDefined({
      name: input.name?.trim(),
      brand: input.brand?.trim(),
      website: input.website?.trim(),
      priceBought: input.priceBought,
      priceBoughtUnknown: input.priceBoughtUnknown,
      originalPrice: input.originalPrice,
      date:
        input.date !== undefined ? normalizeDate(input.date).date : undefined,
      dateUnknown:
        input.dateUnknown ??
        (input.date !== undefined ? normalizeDate(input.date).dateUnknown : undefined),
      purchaseGroupId: input.purchaseGroupId,
      allocatedCost: input.allocatedCost,
      purchaseGroupTotal: input.purchaseGroupTotal,
      tradeInCredit: input.tradeInCredit,
      warrantyRegistered: input.warrantyRegistered,
      warrantyReminderDate: input.warrantyReminderDate,
      model: input.model,
      sku: input.sku,
      color: input.color,
      size: input.size,
      category: input.category,
      condition: input.condition,
      notes: input.notes,
      description,
      purchaseLocation: input.purchaseLocation,
      storeId: input.storeId,
      brandId,
      warrantyExpiry: input.warrantyExpiry,
      serialNumber: input.serialNumber,
      listingStatus: input.listingStatus,
      listingPlatforms: input.listingPlatforms,
      disposition: input.disposition,
      soldAt: input.soldAt,
      soldWhere: input.soldWhere,
      specifications: input.specifications,
      ownershipStatus: input.ownershipStatus,
      orderReference: input.orderReference,
      purchaseUrl: input.purchaseUrl,
      retailer: input.retailer,
      tags: input.tags,
    })

    if (Object.keys(patch).length === 0 && !input.imageUrls?.length) {
      return { ok: false, error: "No fields to update" }
    }

    if (Object.keys(patch).length > 0) {
      await updateProductDoc(productId, patch as Record<string, unknown>)
    }

    let imagesAttached = 0
    if (input.imageUrls?.length) {
      const { attachProductImages } = await import(
        "@/lib/server/resale/product-media"
      )
      const media = await attachProductImages(uid, {
        query: productId,
        imageUrls: input.imageUrls,
      })
      if (media.ok) imagesAttached = media.added
    }

    return {
      ok: true,
      productId,
      created: false,
      brandId: brandId ?? null,
      ...(imagesAttached ? { imagesAttached } : {}),
    }
  }

  if (!input.name?.trim() || !input.brand?.trim()) {
    return { ok: false, error: "name and brand are required to create" }
  }
  if (!input.website?.trim() || !isAbsoluteUrl(input.website)) {
    return { ok: false, error: "website must be a valid URL to create" }
  }
  const priceUnknown = input.priceBoughtUnknown === true
  if (
    !priceUnknown &&
    (input.priceBought === undefined || input.priceBought <= 0)
  ) {
    return {
      ok: false,
      error:
        "priceBought must be greater than 0 to create (or pass priceBoughtUnknown:true)",
    }
  }

  const brandName = input.brand.trim()

  if (input.rejectDuplicate !== false) {
    const products = await listProductsByUser(uid, "have")
    const dup = matchOwnedProduct(
      products,
      `${brandName} ${input.name} ${input.model || ""} ${input.sku || ""}`
    )
    if (dup?.id) {
      return {
        ok: false,
        error: `Possible duplicate have product: ${dup.id} (${dup.brand} ${dup.name}). Pass productId or matchQuery to update, or rejectDuplicate:false to force create.`,
      }
    }
  }

  const priceBought = priceUnknown ? 0 : (input.priceBought as number)
  const originalPrice =
    input.originalPrice !== undefined && input.originalPrice > 0
      ? input.originalPrice
      : priceBought > 0
        ? priceBought
        : 0

  const doc = pickDefined({
    type: "have" as const,
    name: input.name.trim(),
    brand: brandName,
    website: input.website.trim(),
    originalPrice,
    priceBought,
    priceBoughtUnknown: priceUnknown || undefined,
    date: normalizeDate(input.date).date,
    dateUnknown: input.dateUnknown ?? normalizeDate(input.date).dateUnknown,
    purchaseGroupId: input.purchaseGroupId,
    allocatedCost: input.allocatedCost,
    purchaseGroupTotal: input.purchaseGroupTotal,
    tradeInCredit: input.tradeInCredit,
    warrantyRegistered: input.warrantyRegistered,
    warrantyReminderDate: input.warrantyReminderDate,
    userId: uid,
    model: input.model,
    sku: input.sku,
    color: input.color,
    size: input.size,
    category: input.category,
    condition: input.condition,
    notes: input.notes,
    description: description || undefined,
    purchaseLocation: input.purchaseLocation,
    storeId: input.storeId ?? undefined,
    brandId: brandId ?? null,
    warrantyExpiry: input.warrantyExpiry,
    serialNumber: input.serialNumber,
    listingStatus: input.listingStatus || "not_listed",
    listingPlatforms: input.listingPlatforms,
    disposition: input.disposition || "kept",
    soldAt: input.soldAt,
    soldWhere: input.soldWhere,
    specifications: input.specifications,
    ownershipStatus: input.ownershipStatus || "owned",
    orderReference: input.orderReference,
    purchaseUrl: input.purchaseUrl,
    retailer: input.retailer,
    tags: input.tags,
  })

  const id = await createProductDoc(
    doc as Omit<HaveProduct, "id" | "createdAt" | "updatedAt">
  )

  let imagesAttached = 0
  if (input.imageUrls?.length) {
    const { attachProductImages } = await import(
      "@/lib/server/resale/product-media"
    )
    const media = await attachProductImages(uid, {
      query: id,
      imageUrls: input.imageUrls,
    })
    if (media.ok) imagesAttached = media.added
  }

  return {
    ok: true,
    productId: id,
    created: true,
    brandId: brandId ?? null,
    ...(imagesAttached ? { imagesAttached } : {}),
  }
}
