import "server-only"
import { randomUUID } from "crypto"
import {
  createGroceryProductDoc,
  findGroceryProductByKey,
  getGroceryProductById,
  listGroceryProductsByUser,
  updateGroceryProductDoc,
} from "@/lib/server/repositories/grocery-products.repository"
import { uploadUserAssetDetailed } from "@/lib/server/storage-admin"
import {
  listReceiptsByUser,
  updateReceiptDoc,
} from "@/lib/server/repositories/receipts.repository"
import { importUserAssetFromUrl } from "@/lib/server/resale/product-media"
import { identifyGroceryProduct } from "@/lib/server/ai/grocery-product-identify"
import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import { isShoppingReceipt } from "@/lib/types/receipt"
import {
  GROCERY_PRODUCT_SCHEMA_VERSION,
  type GroceryImageMatchType,
  type GroceryImageReference,
  type GroceryProduct,
  type GroceryVerificationStatus,
} from "@/lib/types/grocery-product"
import { discoverGroceryProductImage } from "@/lib/server/grocery-image-discovery"
import { groceryProductKey } from "@/lib/utils/grocery-product-key"
import { grocerySearchNeedles } from "@/lib/utils/grocery-categories"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"
import { assertSafeRemoteUrl } from "@/lib/utils/ssrf"

const NON_PRODUCT = new Set(["discount", "excluded"])

function isProductLine(item: ReceiptItem): boolean {
  return !NON_PRODUCT.has(item.reconciliationStatus || "")
}

function mergeAliases(product: Partial<GroceryProduct>, extra: string[]): string[] {
  return [
    ...new Set(
      [...(product.aliases || []), ...extra]
        .map((value) => value.trim())
        .filter(Boolean)
        .slice(0, 32)
    ),
  ]
}

export async function upsertGroceryProduct(
  uid: string,
  input: {
    key?: string
    name: string
    nameEn?: string
    brand?: string
    barcode?: string
    packSize?: number
    unit?: string
    category?: string
    aliases?: string[]
    lastPurchasedAt?: string
    lastRetailer?: string
    incrementPurchase?: boolean
    verificationStatus?: GroceryVerificationStatus
    imageMatchConfidence?: number
  }
): Promise<GroceryProduct> {
  const name = input.name.trim()
  const key = input.key?.trim() || groceryProductKey(name)
  const nameEn = translateGroceryItemName(name, input.nameEn)
  const existing = await findGroceryProductByKey(uid, key)
  const aliases = mergeAliases(existing || {}, [
    name,
    nameEn,
    input.brand || "",
    ...(input.aliases || []),
    ...grocerySearchNeedles(nameEn),
    ...grocerySearchNeedles(name),
  ])

  if (existing?.id) {
    const updates: Record<string, unknown> = {
      name: existing.name || name,
      nameEn: existing.nameEn || nameEn,
      localisedNames: {
        da: existing.localisedNames?.da || name,
        en: existing.localisedNames?.en || nameEn,
      },
      aliases,
      brand: input.brand || existing.brand,
      barcode: input.barcode || existing.barcode,
      packSize: input.packSize ?? existing.packSize,
      unit: input.unit || existing.unit,
      category: input.category || existing.category,
      lastPurchasedAt: input.lastPurchasedAt || existing.lastPurchasedAt,
      lastRetailer: input.lastRetailer || existing.lastRetailer,
      purchaseCount: input.incrementPurchase
        ? (existing.purchaseCount || 0) + 1
        : existing.purchaseCount || 0,
      verificationStatus:
        existing.verificationStatus === "verified"
          ? "verified"
          : input.verificationStatus || existing.verificationStatus || "unverified",
      imageMatchConfidence:
        input.imageMatchConfidence ?? existing.imageMatchConfidence,
      schemaVersion: GROCERY_PRODUCT_SCHEMA_VERSION,
    }
    await updateGroceryProductDoc(existing.id, updates)
    return { ...existing, ...updates, id: existing.id, userId: uid, key }
  }

  const payload: Omit<GroceryProduct, "id" | "createdAt" | "updatedAt"> = {
    userId: uid,
    schemaVersion: GROCERY_PRODUCT_SCHEMA_VERSION,
    key,
    name,
    nameEn,
    localisedNames: { da: name, en: nameEn },
    brand: input.brand,
    barcode: input.barcode,
    packSize: input.packSize,
    unit: input.unit,
    category: input.category,
    aliases,
    imageReferences: [],
    verificationStatus: input.verificationStatus || "unverified",
    imageMatchConfidence: input.imageMatchConfidence,
    lastPurchasedAt: input.lastPurchasedAt,
    lastRetailer: input.lastRetailer,
    purchaseCount: input.incrementPurchase ? 1 : 0,
  }
  const id = await createGroceryProductDoc(payload)
  return { ...payload, id }
}

export async function syncGroceryCatalogueFromReceipt(
  uid: string,
  receipt: Receipt,
  options?: { incrementPurchase?: boolean }
): Promise<ReceiptItem[]> {
  const items: ReceiptItem[] = []
  for (const item of receipt.items || []) {
    if (!isProductLine(item)) {
      items.push(item)
      continue
    }
    const name = (item.name || item.productId || "Item").trim()
    const product = await upsertGroceryProduct(uid, {
      key: item.productId?.startsWith("g:") ? item.productId : groceryProductKey(name),
      name,
      nameEn: item.nameEn,
      brand: item.brand,
      barcode: item.barcode,
      packSize: item.packSize,
      unit: item.unit,
      category: item.category,
      aliases: item.aliases,
      lastPurchasedAt: receipt.receiptDate,
      lastRetailer: receipt.storeName,
      incrementPurchase: options?.incrementPurchase !== false,
    })
    items.push({
      ...item,
      groceryProductId: product.id,
      thumbnailUrl: product.thumbnailUrl || item.thumbnailUrl,
      brand: item.brand || product.brand,
      barcode: item.barcode || product.barcode,
      packSize: item.packSize ?? product.packSize,
    })
  }
  return items
}

export async function searchGroceryProducts(
  uid: string,
  query?: string
): Promise<GroceryProduct[]> {
  const products = await listGroceryProductsByUser(uid)
  const q = query?.trim()
  if (!q) return products
  const needles = grocerySearchNeedles(q)
  return products.filter((product) => {
    const hay = [
      product.name,
      product.nameEn,
      product.localisedNames?.da,
      product.localisedNames?.en,
      product.brand,
      product.barcode,
      product.category,
      ...(product.aliases || []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
    return needles.some((needle) => hay.includes(needle.toLowerCase()))
  })
}

export async function getOwnedGroceryProduct(uid: string, productId: string) {
  const product = await getGroceryProductById(productId)
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Grocery product not found" }
  }
  return { ok: true as const, product }
}

async function backfillReceiptThumbnails(
  uid: string,
  product: GroceryProduct,
  thumbnailUrl: string
) {
  const receipts = (await listReceiptsByUser(uid)) || []
  for (const receipt of receipts) {
    let changed = false
    const items = (receipt.items || []).map((item) => {
      const match =
        item.groceryProductId === product.id || item.productId === product.key
      if (!match) return item
      changed = true
      return { ...item, groceryProductId: product.id, thumbnailUrl }
    })
    if (changed && receipt.id) {
      await updateReceiptDoc(receipt.id, { items })
    }
  }
}

async function backfillAllReceiptThumbnails(uid: string) {
  const [receipts, products] = await Promise.all([
    listReceiptsByUser(uid),
    listGroceryProductsByUser(uid),
  ])
  const byId = new Map(
    (products || [])
      .filter((product) => product.id && product.thumbnailUrl)
      .map((product) => [product.id!, product])
  )
  const byKey = new Map(
    (products || [])
      .filter((product) => product.thumbnailUrl)
      .map((product) => [product.key, product])
  )
  for (const receipt of receipts || []) {
    let changed = false
    const items = (receipt.items || []).map((item) => {
      const product =
        (item.groceryProductId && byId.get(item.groceryProductId)) ||
        (item.productId && byKey.get(item.productId)) ||
        undefined
      if (!product?.thumbnailUrl) return item
      if (
        item.thumbnailUrl === product.thumbnailUrl &&
        item.groceryProductId === product.id
      ) {
        return item
      }
      changed = true
      return {
        ...item,
        groceryProductId: product.id,
        thumbnailUrl: product.thumbnailUrl,
      }
    })
    if (changed && receipt.id) {
      await updateReceiptDoc(receipt.id, { items })
    }
  }
}

async function storeGroceryImage(
  uid: string,
  productId: string,
  input: {
    imageUrl?: string
    base64?: string
    mimeType?: string
    file?: { download_url: string; mime_type?: string; file_name?: string }
  }
) {
  const source =
    input.file?.download_url?.trim() ||
    input.imageUrl?.trim() ||
    (input.base64
      ? `data:${input.mimeType || "image/jpeg"};base64,${input.base64.replace(/\s+/g, "")}`
      : "")
  if (!source) throw new Error("Image URL, base64, or file is required")
  if (source.startsWith("data:")) {
    const match = source.match(/^data:([^;]+);base64,(.+)$/)
    if (!match) throw new Error("Invalid data URL")
    const buffer = Buffer.from(match[2], "base64")
    return uploadUserAssetDetailed({
      buffer,
      contentType: match[1],
      originalName: input.file?.file_name || "grocery.jpg",
      userId: uid,
      kind: "images",
      productId,
    })
  }
  assertSafeRemoteUrl(source)
  const imported = await importUserAssetFromUrl(uid, {
    url: source,
    folder: "products",
    productId,
  })
  if (!imported.ok) throw new Error(imported.error)
  return imported
}

export async function addProductImageReference(
  uid: string,
  input: {
    productId: string
    imageUrl?: string
    base64?: string
    mimeType?: string
    file?: { download_url: string; mime_type?: string; file_name?: string }
    source?: string
    sourceUrl?: string
    matchType?: GroceryImageMatchType
    confidence?: number
    verificationStatus?: GroceryVerificationStatus
    setPrimary?: boolean
  }
) {
  const owned = await getOwnedGroceryProduct(uid, input.productId)
  if (!owned.ok) return owned
  const matchType: GroceryImageMatchType =
    input.matchType === "exact" ? "exact" : "representative"
  const verificationStatus: GroceryVerificationStatus =
    input.verificationStatus ||
    (matchType === "exact" ? "verified" : "representative")
  const stored = await storeGroceryImage(uid, input.productId, input)
  const reference: GroceryImageReference = {
    id: randomUUID(),
    url: stored.url,
    thumbnailUrl: stored.thumbnailUrl,
    source: input.source || (matchType === "exact" ? "manufacturer" : "representative"),
    sourceUrl: input.sourceUrl || input.imageUrl,
    matchType,
    confidence: input.confidence,
    verificationStatus,
    createdAt: new Date().toISOString(),
  }
  const imageReferences = [...(owned.product.imageReferences || []), reference]
  const thumbnailUrl =
    input.setPrimary || !owned.product.thumbnailUrl
      ? stored.thumbnailUrl || stored.url
      : owned.product.thumbnailUrl
  await updateGroceryProductDoc(input.productId, {
    imageReferences,
    thumbnailUrl,
    imageMatchConfidence: input.confidence ?? owned.product.imageMatchConfidence,
    verificationStatus:
      matchType === "exact"
        ? "verified"
        : owned.product.verificationStatus === "verified"
          ? "verified"
          : "representative",
  })
  if (thumbnailUrl) {
    await backfillReceiptThumbnails(uid, owned.product, thumbnailUrl)
  }
  return {
    ok: true as const,
    productId: input.productId,
    reference,
    thumbnailUrl,
    matchType,
    verificationStatus,
  }
}

export async function setProductThumbnail(
  uid: string,
  input: { productId: string; thumbnailUrl?: string; imageReferenceId?: string }
) {
  const owned = await getOwnedGroceryProduct(uid, input.productId)
  if (!owned.ok) return owned
  const fromRef = input.imageReferenceId
    ? owned.product.imageReferences?.find((ref) => ref.id === input.imageReferenceId)
    : undefined
  const thumbnailUrl =
    input.thumbnailUrl?.trim() || fromRef?.thumbnailUrl || fromRef?.url
  if (!thumbnailUrl) {
    return { ok: false as const, error: "thumbnailUrl or imageReferenceId is required" }
  }
  await updateGroceryProductDoc(input.productId, { thumbnailUrl })
  await backfillReceiptThumbnails(uid, owned.product, thumbnailUrl)
  return { ok: true as const, productId: input.productId, thumbnailUrl }
}

export async function identifyAndStoreGroceryProduct(
  uid: string,
  productId: string
) {
  const owned = await getOwnedGroceryProduct(uid, productId)
  if (!owned.ok) return owned
  const identified = await identifyGroceryProduct(uid, {
    name: owned.product.name,
    nameEn: owned.product.nameEn,
    brand: owned.product.brand,
    packSize: owned.product.packSize,
    unit: owned.product.unit,
  })
  await updateGroceryProductDoc(productId, {
    nameEn: owned.product.nameEn || identified.nameEn || undefined,
    brand: owned.product.brand || identified.brand || undefined,
    packSize: owned.product.packSize ?? identified.packSize ?? undefined,
    unit: owned.product.unit || identified.unit || undefined,
    verificationStatus:
      owned.product.verificationStatus === "verified"
        ? "verified"
        : identified.verificationStatus,
    imageMatchConfidence: identified.confidence ?? owned.product.imageMatchConfidence,
    lastAiUsage: identified.usage || undefined,
  })
  const refreshed = await getOwnedGroceryProduct(uid, productId)
  const imageDiscovery = refreshed.ok
    ? await discoverAndStoreGroceryProductImage(uid, refreshed.product)
    : { attempted: false, stored: false, matchType: null, note: "Product missing after identify" }
  return {
    ok: true as const,
    productId,
    identified,
    imageDiscovery,
  }
}

export async function enrichReceiptsWithCatalogueThumbs(
  uid: string,
  receipts: Receipt[]
): Promise<Receipt[]> {
  const products = (await listGroceryProductsByUser(uid)) || []
  const byId = new Map(products.filter((product) => product.id).map((product) => [product.id!, product]))
  const byKey = new Map(products.map((product) => [product.key, product]))
  return receipts.map((receipt) => ({
    ...receipt,
    items: (receipt.items || []).map((item) => {
      const product =
        (item.groceryProductId && byId.get(item.groceryProductId)) ||
        (item.productId && byKey.get(item.productId)) ||
        undefined
      if (!product) return item
      return {
        ...item,
        groceryProductId: item.groceryProductId || product.id,
        thumbnailUrl: item.thumbnailUrl || product.thumbnailUrl,
        brand: item.brand || product.brand,
        barcode: item.barcode || product.barcode,
      }
    }),
  }))
}

export async function backfillGroceryCatalogueFromReceipts(uid: string) {
  const receipts = ((await listReceiptsByUser(uid)) || []).filter(isShoppingReceipt)
  let updatedReceipts = 0
  for (const receipt of receipts) {
    const needsCatalogue = (receipt.items || []).some(
      (item) => isProductLine(item) && !item.groceryProductId
    )
    if (!needsCatalogue || !receipt.id) continue
    const items = await syncGroceryCatalogueFromReceipt(uid, receipt, {
      incrementPurchase: true,
    })
    await updateReceiptDoc(receipt.id, { items })
    updatedReceipts += 1
  }
  return { updatedReceipts }
}

export async function discoverAndStoreGroceryProductImage(
  uid: string,
  product: GroceryProduct
) {
  if (!product.id) {
    return {
      attempted: false,
      stored: false,
      matchType: null,
      note: "Product id missing",
    }
  }
  if (product.thumbnailUrl) {
    return {
      attempted: false,
      stored: true,
      matchType: product.imageReferences?.find((ref) => ref.thumbnailUrl === product.thumbnailUrl || ref.url === product.thumbnailUrl)?.matchType ?? null,
      thumbnailUrl: product.thumbnailUrl,
      note: "Existing catalogue thumbnail reused",
    }
  }
  try {
    const candidate = await discoverGroceryProductImage(product)
    if (!candidate) {
      return {
        attempted: true,
        stored: false,
        matchType: null,
        note: "No confirmed manufacturer image and no representative candidate.",
      }
    }
    const stored = await addProductImageReference(uid, {
      productId: product.id,
      imageUrl: candidate.imageUrl,
      source: candidate.source,
      sourceUrl: candidate.sourceUrl,
      matchType: candidate.matchType,
      confidence: candidate.confidence,
      verificationStatus: candidate.matchType === "exact" ? "verified" : "representative",
      setPrimary: true,
    })
    if (!stored.ok) {
      return {
        attempted: true,
        stored: false,
        matchType: candidate.matchType,
        note: stored.error,
      }
    }
    return {
      attempted: true,
      stored: true,
      matchType: stored.matchType,
      thumbnailUrl: stored.thumbnailUrl,
      verificationStatus: stored.verificationStatus,
      note:
        stored.matchType === "exact"
          ? "Stored a barcode-confirmed product image."
          : "Stored a representative image because packaging was not confirmed.",
    }
  } catch (error) {
    return {
      attempted: true,
      stored: false,
      matchType: null,
      note: error instanceof Error ? error.message : "Image store failed",
    }
  }
}

export async function fillMissingGroceryImages(
  uid: string,
  options?: { limit?: number; productId?: string }
) {
  const catalogue = await backfillGroceryCatalogueFromReceipts(uid)
  await backfillAllReceiptThumbnails(uid)
  const products = (await listGroceryProductsByUser(uid)) || []
  const missing = products.filter(
    (product) =>
      product.id &&
      !product.thumbnailUrl &&
      (!options?.productId || product.id === options.productId)
  )
  const limit = Math.min(Math.max(options?.limit ?? 6, 1), 12)
  const results = []
  for (const product of missing.slice(0, limit)) {
    const stored = await discoverAndStoreGroceryProductImage(uid, product)
    results.push({
      productId: product.id,
      name: product.name,
      ...stored,
    })
  }
  await backfillAllReceiptThumbnails(uid)
  const after = (await listGroceryProductsByUser(uid)) || []
  return {
    ok: true as const,
    catalogueReceiptsUpdated: catalogue.updatedReceipts,
    processed: results.length,
    remaining: after.filter((product) => !product.thumbnailUrl).length,
    results,
  }
}
