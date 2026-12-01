/**
 * Create / update “I have” products via MCP / chat (no want → have conversion required).
 */

import {
  createProductDoc,
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import type { HaveProduct, ListingStatus } from "@/lib/types/product"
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

export type UpsertHaveProductInput = {
  productId?: string
  /** Fuzzy match existing have when productId omitted (idempotent update) */
  matchQuery?: string
  name?: string
  brand?: string
  website?: string
  /** Actual purchase price (required on create) */
  priceBought?: number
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
  /** When true (default), refuse create if a near-duplicate have exists */
  rejectDuplicate?: boolean
}

function normalizeDate(raw?: string): string {
  if (raw && /^\d{4}-\d{2}-\d{2}/.test(raw.trim())) {
    return raw.trim().slice(0, 10)
  }
  return new Date().toISOString().slice(0, 10)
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
  if (input.website !== undefined && input.website !== "" && !isAbsoluteUrl(input.website)) {
    return { ok: false, error: "website must be a valid URL" }
  }
  if (
    input.priceBought !== undefined &&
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
      originalPrice: input.originalPrice,
      date: input.date !== undefined ? normalizeDate(input.date) : undefined,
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
  if (input.priceBought === undefined || input.priceBought <= 0) {
    return { ok: false, error: "priceBought must be greater than 0 to create" }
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

  const originalPrice =
    input.originalPrice !== undefined && input.originalPrice > 0
      ? input.originalPrice
      : input.priceBought

  const doc = pickDefined({
    type: "have" as const,
    name: input.name.trim(),
    brand: brandName,
    website: input.website.trim(),
    originalPrice,
    priceBought: input.priceBought,
    date: normalizeDate(input.date),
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
