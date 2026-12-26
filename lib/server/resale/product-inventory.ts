/**
 * MCP/chat inventory ops: search, details, archive, relationships, generic update/upsert.
 */

import {
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import type {
  HaveProduct,
  OwnershipStatus,
  Product,
  ProductRelationType,
  ProductRelationship,
  ProductType,
  WantProduct,
} from "@/lib/types/product"
import { pickDefined } from "@/lib/utils/firestore-sanitize"
import { matchOwnedProduct } from "@/lib/utils/match-owned-product"
import { normalizeProductImages } from "@/lib/utils/product-images"
import { pickPrimaryProductImage } from "@/lib/utils/product-thumbnail"
import { htmlToPlainText } from "@/lib/utils/html-plain-text"
import {
  upsertHaveProduct,
  type UpsertHaveProductInput,
} from "@/lib/server/resale/have-products"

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

const RELATIONS = new Set<ProductRelationType>([
  "accessory_for",
  "compatible_with",
  "part_of_bundle",
  "replacement_for",
  "replaced_by",
  "trade_in_for",
])

function haystack(p: Product): string {
  return [
    p.id,
    p.name,
    p.brand,
    p.model,
    p.sku,
    p.category,
    p.color,
    p.serialNumber,
    p.notes,
    (p as { orderReference?: string }).orderReference,
    (p as { retailer?: string }).retailer,
    (p as { ownershipStatus?: string }).ownershipStatus,
    p.type === "have" ? p.purchaseLocation : "",
    ...(p.tags || []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
}

export async function searchProducts(
  uid: string,
  input: {
    query?: string
    type?: ProductType | "all"
    ownershipStatus?: OwnershipStatus
    brand?: string
    category?: string
    includeArchived?: boolean
    limit?: number
  }
) {
  const type =
    input.type === "want" || input.type === "have" ? input.type : undefined
  let products = await listProductsByUser(uid, type)
  if (!input.includeArchived) {
    products = products.filter((p) => !(p as { archived?: boolean }).archived)
  }
  if (input.brand?.trim()) {
    const b = input.brand.trim().toLowerCase()
    products = products.filter((p) => p.brand.toLowerCase().includes(b))
  }
  if (input.category?.trim()) {
    const c = input.category.trim().toLowerCase()
    products = products.filter((p) =>
      (p.category || "").toLowerCase().includes(c)
    )
  }
  if (input.ownershipStatus) {
    if (!OWNERSHIP.has(input.ownershipStatus)) {
      return { ok: false as const, error: "invalid ownershipStatus" }
    }
    products = products.filter(
      (p) =>
        (p as { ownershipStatus?: string }).ownershipStatus ===
        input.ownershipStatus
    )
  }
  if (input.query?.trim()) {
    const tokens = input.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    products = products.filter((p) => {
      const h = haystack(p)
      return tokens.every((t) => h.includes(t))
    })
  }
  const limit = Math.min(Math.max(input.limit ?? 40, 1), 100)
  const sliced = products.slice(0, limit)
  return {
    ok: true as const,
    count: sliced.length,
    totalMatched: products.length,
    products: sliced.map((p) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      brand: p.brand,
      model: p.model ?? null,
      sku: p.sku ?? null,
      category: p.category ?? null,
      color: p.color ?? null,
      ownershipStatus: (p as { ownershipStatus?: string }).ownershipStatus ?? null,
      archived: Boolean((p as { archived?: boolean }).archived),
      imageCount: normalizeProductImages(p.images).length,
      orderReference: (p as { orderReference?: string }).orderReference ?? null,
      priceBought: p.type === "have" ? p.priceBought : null,
      originalPrice: p.originalPrice,
      date: p.date,
    })),
  }
}

export async function getProductDetails(
  uid: string,
  input: { productId?: string; query?: string; detailed?: boolean }
) {
  let product: Product | null = null
  if (input.productId?.trim()) {
    product = await getProductById(input.productId.trim())
  } else if (input.query?.trim()) {
    const all = await listProductsByUser(uid)
    product = matchOwnedProduct(all, input.query) || null
  } else {
    return { ok: false as const, error: "productId or query is required" }
  }
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }

  const images = normalizeProductImages(product.images)
  const documents = normalizeProductImages(
    (product as { documents?: unknown }).documents
  )
  const related =
    ((product as { relatedProducts?: ProductRelationship[] }).relatedProducts ||
      []) as ProductRelationship[]

  const compact = {
    id: product.id,
    type: product.type,
    name: product.name,
    brand: product.brand,
    brandId: product.brandId ?? null,
    model: product.model ?? null,
    sku: product.sku ?? null,
    category: product.category ?? null,
    color: product.color ?? null,
    size: product.size ?? null,
    condition: product.condition ?? null,
    serialNumber: product.serialNumber ?? null,
    website: product.website,
    originalPrice: product.originalPrice,
    date: product.date,
    ownershipStatus:
      (product as { ownershipStatus?: string }).ownershipStatus ?? null,
    orderReference:
      (product as { orderReference?: string }).orderReference ?? null,
    retailer: (product as { retailer?: string }).retailer ?? null,
    purchaseUrl: (product as { purchaseUrl?: string }).purchaseUrl ?? null,
    archived: Boolean((product as { archived?: boolean }).archived),
    tags: product.tags ?? [],
    descriptionPreview:
      htmlToPlainText(product.description || "").slice(0, 400) || null,
    imageCount: images.length,
    documentCount: documents.length,
    relatedCount: related.length,
    primaryImageUrl: pickPrimaryProductImage(images)?.url || null,
  }

  if (!input.detailed) {
    return { ok: true as const, product: compact }
  }

  return {
    ok: true as const,
    product: {
      ...compact,
      description: product.description ?? null,
      notes: product.notes ?? null,
      specifications: product.specifications ?? null,
      images,
      documents,
      relatedProducts: related,
      ...(product.type === "have"
        ? {
            priceBought: product.priceBought,
            purchaseLocation: product.purchaseLocation ?? null,
            storeId: product.storeId ?? null,
            listingStatus: product.listingStatus ?? null,
            listingPlatforms: product.listingPlatforms ?? null,
            disposition: product.disposition ?? null,
            warrantyExpiry: product.warrantyExpiry ?? null,
            receiptId: product.receiptId ?? null,
            soldAt: product.soldAt ?? null,
            soldWhere: product.soldWhere ?? null,
          }
        : {
            targetPrice: product.targetPrice ?? null,
            currentPrice: product.currentPrice ?? null,
            buyingStage: product.buyingStage ?? null,
            wantBasketId: product.wantBasketId ?? null,
            priceBenchmarks: product.priceBenchmarks ?? [],
            researchVisits: product.researchVisits ?? [],
            researchLinks: product.researchLinks ?? [],
          }),
    },
  }
}

export async function updateProductFields(
  uid: string,
  input: {
    productId?: string
    matchQuery?: string
    /** Explicit clears: field names to delete */
    clearFields?: string[]
    [key: string]: unknown
  }
) {
  const {
    productId: pid,
    matchQuery,
    clearFields,
    ...rest
  } = input

  let productId = pid?.trim() || ""
  if (!productId && matchQuery?.trim()) {
    const all = await listProductsByUser(uid)
    const match = matchOwnedProduct(all, matchQuery)
    if (match?.id) productId = match.id
  }
  if (!productId) {
    return { ok: false as const, error: "productId or matchQuery is required" }
  }

  const existing = await getProductById(productId)
  if (!existing || existing.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }

  if (existing.type === "have") {
    // Prefer have upsert for typed have fields when enough context
    const havePatch = pickDefined({
      productId,
      name: typeof rest.name === "string" ? rest.name : undefined,
      brand: typeof rest.brand === "string" ? rest.brand : undefined,
      website: typeof rest.website === "string" ? rest.website : undefined,
      priceBought:
        typeof rest.priceBought === "number" ? rest.priceBought : undefined,
      originalPrice:
        typeof rest.originalPrice === "number" ? rest.originalPrice : undefined,
      date: typeof rest.date === "string" ? rest.date : undefined,
      model: typeof rest.model === "string" ? rest.model : undefined,
      sku: typeof rest.sku === "string" ? rest.sku : undefined,
      color: typeof rest.color === "string" ? rest.color : undefined,
      size: typeof rest.size === "string" ? rest.size : undefined,
      category: typeof rest.category === "string" ? rest.category : undefined,
      condition:
        typeof rest.condition === "string" ? rest.condition : undefined,
      notes: typeof rest.notes === "string" ? rest.notes : undefined,
      description:
        typeof rest.description === "string" ? rest.description : undefined,
      purchaseLocation:
        typeof rest.purchaseLocation === "string"
          ? rest.purchaseLocation
          : undefined,
      serialNumber:
        typeof rest.serialNumber === "string" ? rest.serialNumber : undefined,
      warrantyExpiry:
        typeof rest.warrantyExpiry === "string"
          ? rest.warrantyExpiry
          : undefined,
      listingStatus:
        rest.listingStatus === "not_listed" ||
        rest.listingStatus === "selling" ||
        rest.listingStatus === "sold"
          ? rest.listingStatus
          : undefined,
      disposition:
        rest.disposition === "kept" ||
        rest.disposition === "selling" ||
        rest.disposition === "sold" ||
        rest.disposition === "gifted" ||
        rest.disposition === "recycled"
          ? rest.disposition
          : undefined,
      specifications:
        rest.specifications && typeof rest.specifications === "object"
          ? (rest.specifications as Record<string, string>)
          : undefined,
    })

    const extra = pickDefined({
      ownershipStatus:
        typeof rest.ownershipStatus === "string" &&
        OWNERSHIP.has(rest.ownershipStatus as OwnershipStatus)
          ? rest.ownershipStatus
          : undefined,
      orderReference:
        typeof rest.orderReference === "string" ? rest.orderReference : undefined,
      purchaseUrl:
        typeof rest.purchaseUrl === "string" ? rest.purchaseUrl : undefined,
      retailer: typeof rest.retailer === "string" ? rest.retailer : undefined,
      tags: Array.isArray(rest.tags)
        ? (rest.tags as unknown[]).filter((t): t is string => typeof t === "string")
        : undefined,
    })

    const changed: string[] = []
    if (Object.keys(havePatch).length > 1) {
      // more than productId
      const res = await upsertHaveProduct(
        uid,
        havePatch as UpsertHaveProductInput
      )
      if (!res.ok) return res
      changed.push(...Object.keys(havePatch).filter((k) => k !== "productId"))
    }
    if (Object.keys(extra).length > 0) {
      await updateProductDoc(productId, extra as Record<string, unknown>)
      changed.push(...Object.keys(extra))
    }
    if (clearFields?.length) {
      const clears: Record<string, null> = {}
      for (const f of clearFields) {
        if (typeof f === "string" && f.trim()) clears[f.trim()] = null
      }
      if (Object.keys(clears).length) {
        await updateProductDoc(productId, clears)
        changed.push(...Object.keys(clears).map((k) => `clear:${k}`))
      }
    }
    if (changed.length === 0) {
      return { ok: false as const, error: "No fields to update" }
    }
    return {
      ok: true as const,
      productId,
      changedFields: [...new Set(changed)],
    }
  }

  // want / generic
  const patch = pickDefined({
    name: typeof rest.name === "string" ? rest.name : undefined,
    brand: typeof rest.brand === "string" ? rest.brand : undefined,
    website: typeof rest.website === "string" ? rest.website : undefined,
    originalPrice:
      typeof rest.originalPrice === "number" ? rest.originalPrice : undefined,
    date: typeof rest.date === "string" ? rest.date : undefined,
    model: typeof rest.model === "string" ? rest.model : undefined,
    sku: typeof rest.sku === "string" ? rest.sku : undefined,
    color: typeof rest.color === "string" ? rest.color : undefined,
    category: typeof rest.category === "string" ? rest.category : undefined,
    notes: typeof rest.notes === "string" ? rest.notes : undefined,
    description:
      typeof rest.description === "string" ? rest.description : undefined,
    ownershipStatus:
      typeof rest.ownershipStatus === "string" &&
      OWNERSHIP.has(rest.ownershipStatus as OwnershipStatus)
        ? rest.ownershipStatus
        : undefined,
    orderReference:
      typeof rest.orderReference === "string" ? rest.orderReference : undefined,
    tags: Array.isArray(rest.tags)
      ? (rest.tags as unknown[]).filter((t): t is string => typeof t === "string")
      : undefined,
  })
  if (Object.keys(patch).length === 0 && !clearFields?.length) {
    return { ok: false as const, error: "No fields to update" }
  }
  if (Object.keys(patch).length) {
    await updateProductDoc(productId, patch as Record<string, unknown>)
  }
  if (clearFields?.length) {
    const clears: Record<string, null> = {}
    for (const f of clearFields) {
      if (typeof f === "string" && f.trim()) clears[f.trim()] = null
    }
    if (Object.keys(clears).length) await updateProductDoc(productId, clears)
  }
  return {
    ok: true as const,
    productId,
    changedFields: [
      ...Object.keys(patch),
      ...(clearFields || []).map((k) => `clear:${k}`),
    ],
  }
}

export async function upsertProduct(
  uid: string,
  input: {
    productId?: string
    type?: "have" | "want"
    matchQuery?: string
    [key: string]: unknown
  }
) {
  const type = input.type === "want" ? "want" : "have"
  if (type === "have") {
    return upsertHaveProduct(uid, {
      productId: input.productId,
      matchQuery: input.matchQuery,
      name: typeof input.name === "string" ? input.name : undefined,
      brand: typeof input.brand === "string" ? input.brand : undefined,
      website: typeof input.website === "string" ? input.website : undefined,
      priceBought:
        typeof input.priceBought === "number" ? input.priceBought : undefined,
      originalPrice:
        typeof input.originalPrice === "number"
          ? input.originalPrice
          : undefined,
      date: typeof input.date === "string" ? input.date : undefined,
      model: typeof input.model === "string" ? input.model : undefined,
      sku: typeof input.sku === "string" ? input.sku : undefined,
      color: typeof input.color === "string" ? input.color : undefined,
      category: typeof input.category === "string" ? input.category : undefined,
      condition:
        typeof input.condition === "string" ? input.condition : undefined,
      notes: typeof input.notes === "string" ? input.notes : undefined,
      description:
        typeof input.description === "string" ? input.description : undefined,
      purchaseLocation:
        typeof input.purchaseLocation === "string"
          ? input.purchaseLocation
          : undefined,
      serialNumber:
        typeof input.serialNumber === "string" ? input.serialNumber : undefined,
      ownershipStatus:
        typeof input.ownershipStatus === "string" &&
        OWNERSHIP.has(input.ownershipStatus as OwnershipStatus)
          ? (input.ownershipStatus as OwnershipStatus)
          : undefined,
      orderReference:
        typeof input.orderReference === "string"
          ? input.orderReference
          : undefined,
      purchaseUrl:
        typeof input.purchaseUrl === "string" ? input.purchaseUrl : undefined,
      retailer:
        typeof input.retailer === "string" ? input.retailer : undefined,
      tags: Array.isArray(input.tags)
        ? (input.tags as unknown[]).filter(
            (t): t is string => typeof t === "string"
          )
        : undefined,
      rejectDuplicate:
        typeof input.rejectDuplicate === "boolean"
          ? input.rejectDuplicate
          : undefined,
    })
  }
  return {
    ok: false as const,
    error: "upsert_product for want: use upsert_want_product",
  }
}

export async function archiveProduct(
  uid: string,
  input: { productId?: string; query?: string; archived?: boolean }
) {
  let productId = input.productId?.trim() || ""
  if (!productId && input.query?.trim()) {
    const all = await listProductsByUser(uid)
    const match = matchOwnedProduct(all, input.query)
    if (match?.id) productId = match.id
  }
  if (!productId) {
    return { ok: false as const, error: "productId or query is required" }
  }
  const existing = await getProductById(productId)
  if (!existing || existing.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  const archived = input.archived !== false
  await updateProductDoc(productId, {
    archived,
    archivedAt: archived ? new Date().toISOString() : null,
    ...(archived ? { ownershipStatus: "archived" } : {}),
  })
  return { ok: true as const, productId, archived }
}

export async function linkProducts(
  uid: string,
  input: {
    fromProductId: string
    toProductId: string
    relation: ProductRelationType
    notes?: string
    bidirectional?: boolean
  }
) {
  if (!RELATIONS.has(input.relation)) {
    return { ok: false as const, error: "invalid relation" }
  }
  const from = await getProductById(input.fromProductId)
  const to = await getProductById(input.toProductId)
  if (!from || from.userId !== uid || !to || to.userId !== uid) {
    return { ok: false as const, error: "One or both products not found" }
  }

  async function addLink(
    productId: string,
    existing: Product,
    targetId: string,
    relation: ProductRelationType
  ) {
    const list = [
      ...(((existing as { relatedProducts?: ProductRelationship[] })
        .relatedProducts || []) as ProductRelationship[]),
    ]
    if (list.some((r) => r.productId === targetId && r.relation === relation)) {
      return
    }
    list.push({
      productId: targetId,
      relation,
      ...(input.notes ? { notes: input.notes } : {}),
    })
    await updateProductDoc(productId, { relatedProducts: list })
  }

  await addLink(input.fromProductId, from, input.toProductId, input.relation)

  if (input.bidirectional) {
    const inverse: Record<ProductRelationType, ProductRelationType> = {
      accessory_for: "compatible_with",
      compatible_with: "compatible_with",
      part_of_bundle: "part_of_bundle",
      replacement_for: "replaced_by",
      replaced_by: "replacement_for",
      trade_in_for: "replaced_by",
    }
    await addLink(
      input.toProductId,
      to,
      input.fromProductId,
      inverse[input.relation]
    )
  }

  return {
    ok: true as const,
    fromProductId: input.fromProductId,
    toProductId: input.toProductId,
    relation: input.relation,
  }
}

/**
 * Inventory completeness audit for MCP/chat — missing photos, descriptions,
 * want-vs-have hints, and sold items still holding media.
 */
export async function auditInventory(
  uid: string,
  input: {
    type?: ProductType | "all"
    includeArchived?: boolean
    limit?: number
  } = {}
) {
  const type =
    input.type === "want" || input.type === "have" ? input.type : undefined
  let products = await listProductsByUser(uid, type)
  if (!input.includeArchived) {
    products = products.filter((p) => !(p as { archived?: boolean }).archived)
  }

  const gaps: Array<{
    id: string
    type: ProductType
    name: string
    brand: string
    photoCount: number
    documentCount: number
    hasDescription: boolean
    descriptionPreview: string | null
    ownershipStatus: string | null
    listingStatus: string | null
    disposition: string | null
    issues: string[]
    suggestedActions: string[]
  }> = []

  for (const p of products) {
    const images = normalizeProductImages(p.images)
    const documents = normalizeProductImages(
      (p as { documents?: unknown }).documents
    )
    const plain = htmlToPlainText(p.description || "").trim()
    const issues: string[] = []
    const suggestedActions: string[] = []

    if (images.length === 0) {
      issues.push("no_photos")
      suggestedActions.push(
        "upload_product_image with direct https image URLs (or create_media_upload_session for local/Dropbox files)"
      )
    }
    const primary = pickPrimaryProductImage(images)
    if (
      primary &&
      (primary.mediaCategory === "receipt" ||
        primary.mediaCategory === "invoice" ||
        primary.mediaCategory === "serial_label")
    ) {
      issues.push("document_used_as_thumbnail")
      suggestedActions.push("set_primary_product_image to a product photo")
    }
    if (p.dateUnknown || !p.date) {
      issues.push("missing_purchase_date")
    }
    if (!plain || plain.length < 40) {
      issues.push(plain ? "thin_description" : "no_description")
      suggestedActions.push(
        "update_product / update_have_product / upsert_want_product with description"
      )
    }
    if (p.type === "want") {
      const stage = (p as WantProduct).buyingStage
      if (stage === "bought" || stage === "ordered") {
        issues.push("want_may_be_owned")
        suggestedActions.push(
          "convert_want_to_have (priceBought or priceBoughtUnknown:true)"
        )
      }
    }
    if (p.type === "have") {
      const h = p as HaveProduct
      if (h.disposition === "sold" || h.listingStatus === "sold") {
        if (images.length > 0) {
          issues.push("sold_still_has_photos")
          suggestedActions.push(
            "optional: remove_product_media / archive_product if photos are obsolete"
          )
        }
      }
      if (
        h.priceBoughtUnknown ||
        (typeof h.priceBought === "number" && h.priceBought <= 0)
      ) {
        issues.push("price_unverified")
      }
    }

    if (issues.length === 0) continue
    gaps.push({
      id: p.id!,
      type: p.type,
      name: p.name,
      brand: p.brand,
      photoCount: images.length,
      documentCount: documents.length,
      hasDescription: plain.length >= 40,
      descriptionPreview: plain.slice(0, 160) || null,
      ownershipStatus:
        (p as { ownershipStatus?: string }).ownershipStatus ?? null,
      listingStatus: p.type === "have" ? p.listingStatus ?? null : null,
      disposition: p.type === "have" ? p.disposition ?? null : null,
      issues,
      suggestedActions: [...new Set(suggestedActions)],
    })
  }

  const limit = Math.min(Math.max(input.limit ?? 100, 1), 200)
  const sliced = gaps.slice(0, limit)
  return {
    ok: true as const,
    totalProducts: products.length,
    gapCount: gaps.length,
    summary: {
      noPhotos: gaps.filter((g) => g.issues.includes("no_photos")).length,
      documentThumbnails: gaps.filter((g) =>
        g.issues.includes("document_used_as_thumbnail")
      ).length,
      missingPurchaseDates: gaps.filter((g) =>
        g.issues.includes("missing_purchase_date")
      ).length,
      noOrThinDescription: gaps.filter(
        (g) =>
          g.issues.includes("no_description") ||
          g.issues.includes("thin_description")
      ).length,
      wantMayBeOwned: gaps.filter((g) => g.issues.includes("want_may_be_owned"))
        .length,
    },
    gaps: sliced,
    workflowHints: [
      "Gmail/email: extract facts in the assistant, then call update_product / create_have_product — MCP cannot read Gmail itself.",
      "Internet photos: find direct https image file URLs (jpg/png/webp), then upload_product_image. Gallery HTML pages will fail.",
      "Local/Dropbox files: create_media_upload_session → PUT bytes → finalize_media_upload (server cannot read C:\\\\Dropbox paths).",
      "Wrong want/have type: convert_want_to_have. Wrong description: update_product with full description HTML/plain.",
    ],
  }
}

export async function getRelatedProducts(
  uid: string,
  input: { productId?: string; query?: string }
) {
  const details = await getProductDetails(uid, {
    productId: input.productId,
    query: input.query,
    detailed: true,
  })
  if (!details.ok) return details
  const related =
    ((details.product as { relatedProducts?: ProductRelationship[] })
      .relatedProducts || []) as ProductRelationship[]
  const items = []
  for (const rel of related) {
    const p = await getProductById(rel.productId)
    if (!p || p.userId !== uid) continue
    items.push({
      relation: rel.relation,
      notes: rel.notes ?? null,
      product: {
        id: p.id,
        name: p.name,
        brand: p.brand,
        type: p.type,
        model: p.model ?? null,
      },
    })
  }
  return {
    ok: true as const,
    productId: (details.product as { id?: string }).id,
    count: items.length,
    related: items,
  }
}
