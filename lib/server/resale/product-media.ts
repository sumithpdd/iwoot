/**
 * Product media for MCP/chat: URL/data upload, list, primary, remove, signed upload sessions.
 */

import { createHash, randomBytes } from "node:crypto"
import {
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import {
  deleteImageAndDerivatives,
  uploadUserAssetDetailed,
  createSignedUploadUrl,
  type UserAssetKind,
} from "@/lib/server/storage-admin"
import {
  isExternalImageUrl,
  isTemporaryHostedFileUrl,
  pickPrimaryProductImage,
} from "@/lib/utils/product-thumbnail"
import { withRetry } from "@/lib/utils/retry"
import { getAdminFirestore } from "@/lib/server/firebase-admin"
import { normalizeProductImages } from "@/lib/utils/product-images"
import { isProductMediaCategory } from "@/lib/utils/product-media-categories"
import { assertImageOrPdfMagic } from "@/lib/utils/file-magic"
import { assertSafeRemoteUrl } from "@/lib/utils/ssrf"
import { matchOwnedProduct } from "@/lib/utils/match-owned-product"
import type {
  ProductImageEntry,
  ProductMediaCategory,
  ProductMediaVisibility,
} from "@/lib/types/product"

const MAX_ATTACH = 12
const UPLOAD_SESSIONS = "mcpUploadSessions"
const SESSION_TTL_MS = 15 * 60 * 1000

function isMediaCategory(value: unknown): value is ProductMediaCategory {
  return isProductMediaCategory(value)
}

function extFromContentType(ct: string, fallbackUrl: string): string {
  if (ct.includes("png")) return "png"
  if (ct.includes("webp")) return "webp"
  if (ct.includes("gif")) return "gif"
  if (ct.includes("pdf")) return "pdf"
  if (ct.includes("heic") || ct.includes("heif")) return "heic"
  if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg"
  const m = fallbackUrl.match(/\.(png|jpe?g|webp|gif|pdf|heic)(\?|$)/i)
  return m ? m[1].toLowerCase().replace("jpeg", "jpg") : "jpg"
}

function checksum(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex")
}

async function resolveOwnedProduct(uid: string, query: string) {
  const products = await listProductsByUser(uid)
  const product =
    products.find((p) => p.id === query.trim()) ||
    matchOwnedProduct(products, query)
  if (!product?.id || product.userId !== uid) return null
  return product
}

async function bufferFromSource(
  source: string,
  allowPdf = false
): Promise<{ buffer: Buffer; contentType: string; originalName: string }> {
  if (source.startsWith("data:")) {
    const match = /^data:([^;,]+);base64,(.+)$/i.exec(source)
    if (!match) throw new Error("Invalid data URL (need base64)")
    const contentType = match[1].trim() || "image/jpeg"
    const isImage = contentType.startsWith("image/")
    const isPdf = contentType === "application/pdf"
    if (!isImage && !(allowPdf && isPdf)) {
      throw new Error("data URL must be image/* or application/pdf")
    }
    const buffer = Buffer.from(match[2], "base64")
    const magic = assertImageOrPdfMagic(buffer, allowPdf)
    const ext = extFromContentType(magic.mimeType, "")
    return { buffer, contentType: magic.mimeType, originalName: `upload.${ext}` }
  }

  assertSafeRemoteUrl(source)
  const res = await withRetry(async () => {
    const response = await fetch(source, {
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: "image/*,application/pdf,*/*",
        "User-Agent": "IWOOT/1.0 (personal inventory; image import)",
      },
      redirect: "follow",
    })
    if (!response.ok) throw new Error(`Failed to download (${response.status})`)
    return response
  })
  const contentType = (res.headers.get("content-type") || "image/jpeg")
    .split(";")[0]
    .trim()
  const isImage = contentType.startsWith("image/")
  const isPdf = contentType === "application/pdf"
  if (!isImage && !(allowPdf && isPdf)) {
    throw new Error(
      `URL did not return an image/PDF (got ${contentType}). Use a direct file URL.`
    )
  }
  const buffer = Buffer.from(await res.arrayBuffer())
  const magic = assertImageOrPdfMagic(buffer, allowPdf)
  const ext = extFromContentType(magic.mimeType || contentType, source)
  return { buffer, contentType: magic.mimeType, originalName: `remote.${ext}` }
}

function withIds(entries: ProductImageEntry[]): ProductImageEntry[] {
  return entries.map((e) =>
    e.id ? e : { ...e, id: `media_${randomBytes(8).toString("hex")}` }
  )
}

export async function attachProductImages(
  uid: string,
  input: {
    query: string
    imageUrls: string[]
    tags?: string[]
    mediaCategory?: ProductMediaCategory
    description?: string
    visibility?: ProductMediaVisibility
    setPrimary?: boolean
    source?: string
  }
): Promise<
  | {
      ok: true
      productId: string
      added: number
      totalImages: number
      mediaIds: string[]
      urls: string[]
      skipped?: string[]
    }
  | { ok: false; error: string }
> {
  const product = await resolveOwnedProduct(uid, input.query)
  if (!product?.id) return { ok: false, error: "Product not found" }

  const sources = (input.imageUrls || [])
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, MAX_ATTACH)
  if (!sources.length) {
    return {
      ok: false,
      error:
        "imageUrls required — pass direct https image URLs or data:image;base64.",
    }
  }

  if (input.mediaCategory && !isMediaCategory(input.mediaCategory)) {
    return { ok: false, error: "invalid mediaCategory" }
  }

  const existing = withIds(normalizeProductImages(product.images))
  const existingChecksums = new Set(
    existing.map((e) => e.checksum).filter(Boolean)
  )
  const added: ProductImageEntry[] = []
  const skipped: string[] = []
  const tags = (input.tags || []).map((t) => t.trim()).filter(Boolean).slice(0, 10)

  for (const source of sources) {
    try {
      const { buffer, contentType, originalName } = await bufferFromSource(
        source,
        false
      )
      const sum = checksum(buffer)
      const duplicateBySource = existing.some(
        (e) => e.sourceUrl && e.sourceUrl === source
      )
      if (
        existingChecksums.has(sum) ||
        added.some((a) => a.checksum === sum) ||
        duplicateBySource
      ) {
        skipped.push(`${source.slice(0, 60)}… → duplicate checksum`)
        continue
      }
      const stored = await uploadUserAssetDetailed({
        buffer,
        contentType,
        originalName,
        userId: uid,
        kind: "images",
        productId: product.id,
      })
      const id = `media_${randomBytes(8).toString("hex")}`
      const persistSourceUrl =
        source.startsWith("http") && !isTemporaryHostedFileUrl(source) ? source : undefined
      added.push({
        id,
        url: stored.url,
        thumbnailUrl: stored.thumbnailUrl,
        originalUrl: stored.originalUrl,
        originalMimeType: stored.originalMimeType,
        tags,
        mediaCategory: input.mediaCategory || "product_photo",
        description: input.description,
        visibility: input.visibility || "private",
        mimeType: stored.mimeType,
        originalName,
        uploadedAt: new Date().toISOString(),
        source: input.source || "mcp",
        sourceUrl: persistSourceUrl,
        checksum: stored.checksum || sum,
        sizeBytes: stored.sizeBytes,
        width: stored.width,
        height: stored.height,
        isPrimary: false,
      })
      existingChecksums.add(sum)
    } catch (e) {
      skipped.push(
        `${source.slice(0, 80)}… → ${e instanceof Error ? e.message : "failed"}`
      )
    }
  }

  if (!added.length) {
    const onlyDuplicates =
      skipped.length > 0 && skipped.every((s) => s.includes("duplicate"))
    if (onlyDuplicates) {
      return {
        ok: true,
        productId: product.id,
        added: 0,
        totalImages: existing.length,
        mediaIds: existing.map((e) => e.id!).filter(Boolean),
        urls: existing.map((e) => e.url),
        skipped,
      }
    }
    return {
      ok: false,
      error: skipped[0] || "No images attached",
    }
  }

  let merged = [...existing, ...added]
  if (input.setPrimary && added[0]) {
    merged = merged.map((m) => ({
      ...m,
      isPrimary: m.id === added[0].id,
    }))
  } else if (!merged.some((m) => m.isPrimary && m.mediaCategory !== "receipt")) {
    const best = pickPrimaryProductImage(merged)
    if (best) {
      merged = merged.map((m) => ({
        ...m,
        isPrimary: (m.id && best.id && m.id === best.id) || m.url === best.url,
      }))
    }
  }

  await updateProductDoc(product.id, { images: merged })
  return {
    ok: true,
    productId: product.id,
    added: added.length,
    totalImages: merged.length,
    mediaIds: added.map((a) => a.id!).filter(Boolean),
    urls: added.map((a) => a.url),
    ...(skipped.length ? { skipped } : {}),
  }
}

/** Alias used by MCP discoverability docs */
export async function uploadProductImage(
  uid: string,
  input: {
    productId?: string
    query?: string
    imageUrl?: string
    imageUrls?: string[]
    base64?: string
    mimeType?: string
    file?: {
      download_url: string
      file_id: string
      mime_type?: string
      file_name?: string
    }
    tags?: string[]
    mediaCategory?: ProductMediaCategory
    description?: string
    visibility?: ProductMediaVisibility
    setPrimary?: boolean
    source?: string
  }
) {
  const query = input.productId || input.query
  if (!query?.trim()) {
    return { ok: false as const, error: "productId or query is required" }
  }
  const urls = [
    ...(input.imageUrls || []),
    ...(input.imageUrl ? [input.imageUrl] : []),
  ]
  if (input.base64?.trim()) {
    const mime = input.mimeType || "image/jpeg"
    urls.push(`data:${mime};base64,${input.base64.replace(/\s+/g, "")}`)
  }
  if (input.file?.download_url?.trim()) {
    urls.push(input.file.download_url.trim())
  }
  return attachProductImages(uid, {
    query,
    imageUrls: urls,
    tags: input.tags,
    mediaCategory: input.mediaCategory,
    description: input.description,
    visibility: input.visibility,
    setPrimary: input.setPrimary,
    source: input.file ? "chatgpt_file" : input.source,
  })
}

export async function uploadProductDocument(
  uid: string,
  input: {
    productId?: string
    query?: string
    fileUrl?: string
    base64?: string
    mimeType?: string
    fileName?: string
    mediaCategory?: ProductMediaCategory
    description?: string
    source?: string
  }
) {
  const query = input.productId || input.query
  if (!query?.trim()) {
    return { ok: false as const, error: "productId or query is required" }
  }
  const product = await resolveOwnedProduct(uid, query)
  if (!product?.id) return { ok: false as const, error: "Product not found" }

  let source = input.fileUrl?.trim() || ""
  if (input.base64?.trim()) {
    const mime = input.mimeType || "application/pdf"
    source = `data:${mime};base64,${input.base64.replace(/\s+/g, "")}`
  }
  if (!source) {
    return {
      ok: false as const,
      error: "fileUrl or base64 is required",
    }
  }

  try {
    const { buffer, contentType, originalName } = await bufferFromSource(
      source,
      true
    )
    const kind: UserAssetKind =
      contentType === "application/pdf" ? "receipts" : "images"
    const stored = await uploadUserAssetDetailed({
      buffer,
      contentType,
      originalName: input.fileName || originalName,
      userId: uid,
      kind,
      productId: product.id,
    })
    const entry: ProductImageEntry = {
      id: `media_${randomBytes(8).toString("hex")}`,
      url: stored.url,
      thumbnailUrl: stored.thumbnailUrl,
      originalUrl: stored.originalUrl,
      originalMimeType: stored.originalMimeType,
      mediaCategory: input.mediaCategory || "invoice",
      description: input.description,
      visibility: "private",
      mimeType: stored.mimeType,
      originalName: input.fileName || originalName,
      uploadedAt: new Date().toISOString(),
      source: input.source || "mcp",
      checksum: stored.checksum,
      sizeBytes: stored.sizeBytes,
      width: stored.width,
      height: stored.height,
      tags: ["document"],
    }
    const docs = withIds(
      normalizeProductImages((product as { documents?: unknown }).documents)
    )
    if (docs.some((d) => d.checksum && d.checksum === entry.checksum)) {
      return {
        ok: false as const,
        error: "Duplicate document (same checksum already attached)",
      }
    }
    docs.push(entry)
    await updateProductDoc(product.id, { documents: docs })
    return {
      ok: true as const,
      productId: product.id,
      mediaId: entry.id!,
      url: stored.url,
      mediaCategory: entry.mediaCategory,
    }
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Document upload failed",
    }
  }
}

export async function listProductMedia(
  uid: string,
  input: { productId?: string; query?: string }
) {
  const q = input.productId || input.query
  if (!q?.trim()) return { ok: false as const, error: "productId or query required" }
  const product = await resolveOwnedProduct(uid, q)
  if (!product?.id) return { ok: false as const, error: "Product not found" }
  const images = withIds(normalizeProductImages(product.images))
  const documents = withIds(
    normalizeProductImages((product as { documents?: unknown }).documents)
  )
  // Persist ids if newly assigned
  if (
    images.some((im, i) => im.id !== normalizeProductImages(product.images)[i]?.id)
  ) {
    await updateProductDoc(product.id, { images })
  }
  return {
    ok: true as const,
    productId: product.id,
    images,
    documents,
    primaryImageId:
      pickPrimaryProductImage(images)?.id ||
      images.find((i) => i.isPrimary)?.id ||
      images[0]?.id ||
      null,
    primaryImageUrl: pickPrimaryProductImage(images)?.url || null,
  }
}

export async function setPrimaryProductImage(
  uid: string,
  input: { productId?: string; query?: string; mediaId: string }
) {
  const q = input.productId || input.query
  if (!q?.trim()) return { ok: false as const, error: "productId or query required" }
  if (!input.mediaId?.trim()) return { ok: false as const, error: "mediaId required" }
  const product = await resolveOwnedProduct(uid, q)
  if (!product?.id) return { ok: false as const, error: "Product not found" }
  let images = withIds(normalizeProductImages(product.images))
  if (!images.some((i) => i.id === input.mediaId)) {
    return { ok: false as const, error: "mediaId not found on product" }
  }
  images = images.map((i) => ({ ...i, isPrimary: i.id === input.mediaId }))
  await updateProductDoc(product.id, { images })
  return { ok: true as const, productId: product.id, primaryMediaId: input.mediaId }
}

export async function updateProductMedia(
  uid: string,
  input: {
    productId?: string
    query?: string
    mediaId: string
    description?: string
    tags?: string[]
    mediaCategory?: ProductMediaCategory
    visibility?: ProductMediaVisibility
  }
) {
  const q = input.productId || input.query
  if (!q?.trim()) return { ok: false as const, error: "productId or query required" }
  const product = await resolveOwnedProduct(uid, q)
  if (!product?.id) return { ok: false as const, error: "Product not found" }
  if (input.mediaCategory && !isMediaCategory(input.mediaCategory)) {
    return { ok: false as const, error: "invalid mediaCategory" }
  }

  const patchEntry = (list: ProductImageEntry[]) =>
    list.map((e) => {
      if (e.id !== input.mediaId) return e
      return {
        ...e,
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.mediaCategory ? { mediaCategory: input.mediaCategory } : {}),
        ...(input.visibility ? { visibility: input.visibility } : {}),
      }
    })

  let images = withIds(normalizeProductImages(product.images))
  let documents = withIds(
    normalizeProductImages((product as { documents?: unknown }).documents)
  )
  const inImages = images.some((i) => i.id === input.mediaId)
  const inDocs = documents.some((i) => i.id === input.mediaId)
  if (!inImages && !inDocs) {
    return { ok: false as const, error: "mediaId not found" }
  }
  if (inImages) images = patchEntry(images)
  if (inDocs) documents = patchEntry(documents)
  await updateProductDoc(product.id, {
    ...(inImages ? { images } : {}),
    ...(inDocs ? { documents } : {}),
  })
  return { ok: true as const, productId: product.id, mediaId: input.mediaId }
}

export async function removeProductMedia(
  uid: string,
  input: {
    productId?: string
    query?: string
    mediaId: string
    deleteStorageObject?: boolean
  }
) {
  const q = input.productId || input.query
  if (!q?.trim()) return { ok: false as const, error: "productId or query required" }
  const product = await resolveOwnedProduct(uid, q)
  if (!product?.id) return { ok: false as const, error: "Product not found" }

  let images = withIds(normalizeProductImages(product.images))
  let documents = withIds(
    normalizeProductImages((product as { documents?: unknown }).documents)
  )
  const img = images.find((i) => i.id === input.mediaId)
  const doc = documents.find((i) => i.id === input.mediaId)
  if (!img && !doc) return { ok: false as const, error: "mediaId not found" }

  const removed = (img || doc)!
  images = images.filter((i) => i.id !== input.mediaId)
  documents = documents.filter((i) => i.id !== input.mediaId)
  if (images.length && !images.some((i) => i.isPrimary)) {
    images[0] = { ...images[0], isPrimary: true }
  }
  await updateProductDoc(product.id, { images, documents })
  if (input.deleteStorageObject !== false) {
    try {
      await deleteImageAndDerivatives({
        url: removed.url,
        thumbnailUrl: removed.thumbnailUrl,
        originalUrl: removed.originalUrl,
        userId: uid,
      })
    } catch {
      /* still removed from product */
    }
  }
  return { ok: true as const, productId: product.id, removedMediaId: input.mediaId }
}

/**
 * Replace all product photos (optional) then attach new image URLs.
 * Use when existing photos are wrong (e.g. sold/traded unit) or empty.
 */
export async function replaceProductImages(
  uid: string,
  input: {
    productId?: string
    query?: string
    imageUrls: string[]
    clearExisting?: boolean
    mediaCategory?: ProductMediaCategory
    tags?: string[]
    source?: string
  }
) {
  const q = input.productId || input.query
  if (!q?.trim()) {
    return { ok: false as const, error: "productId or query is required" }
  }
  const product = await resolveOwnedProduct(uid, q)
  if (!product?.id) return { ok: false as const, error: "Product not found" }

  if (input.clearExisting !== false) {
    const existing = withIds(normalizeProductImages(product.images))
    for (const entry of existing) {
      try {
        await deleteImageAndDerivatives({
          url: entry.url,
          thumbnailUrl: entry.thumbnailUrl,
          originalUrl: entry.originalUrl,
          userId: uid,
        })
      } catch {
        /* continue */
      }
    }
    await updateProductDoc(product.id, { images: [] })
  }

  return attachProductImages(uid, {
    query: product.id,
    imageUrls: input.imageUrls,
    tags: input.tags,
    mediaCategory: input.mediaCategory || "product_photo",
    setPrimary: true,
    source: input.source || "mcp_replace",
  })
}

export async function createMediaUploadSession(
  uid: string,
  input: {
    productId: string
    fileName: string
    contentType: string
    kind?: "image" | "document"
    mediaCategory?: ProductMediaCategory
  }
) {
  const product = await getProductById(input.productId)
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }
  const kind: UserAssetKind =
    input.kind === "document" || input.contentType === "application/pdf"
      ? "receipts"
      : "images"
  const sessionId = `upl_${randomBytes(12).toString("hex")}`
  const signed = await createSignedUploadUrl({
    userId: uid,
    productId: input.productId,
    kind,
    originalName: input.fileName,
    contentType: input.contentType,
  })
  const db = getAdminFirestore()
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()
  await db.collection(UPLOAD_SESSIONS).doc(sessionId).set({
    uid,
    productId: input.productId,
    storagePath: signed.storagePath,
    contentType: input.contentType,
    fileName: input.fileName,
    kind,
    mediaCategory: input.mediaCategory || "product_photo",
    createdAt: new Date().toISOString(),
    expiresAt,
    finalized: false,
  })
  return {
    ok: true as const,
    uploadSessionId: sessionId,
    uploadUrl: signed.uploadUrl,
    storagePath: signed.storagePath,
    expiresAt,
    instructions:
      "PUT the raw file bytes to uploadUrl with Content-Type matching contentType, then call finalize_media_upload with uploadSessionId.",
  }
}

export async function finalizeMediaUpload(
  uid: string,
  input: {
    uploadSessionId: string
    description?: string
    tags?: string[]
    setPrimary?: boolean
    asDocument?: boolean
  }
) {
  const db = getAdminFirestore()
  const ref = db.collection(UPLOAD_SESSIONS).doc(input.uploadSessionId)
  const snap = await ref.get()
  if (!snap.exists) return { ok: false as const, error: "Upload session not found" }
  const data = snap.data()!
  if (data.uid !== uid) return { ok: false as const, error: "Forbidden" }
  if (data.finalized === true) {
    return { ok: false as const, error: "Upload session already finalized" }
  }
  if (new Date(String(data.expiresAt)).getTime() < Date.now()) {
    return { ok: false as const, error: "Upload session expired" }
  }

  const { finalizeSignedUpload } = await import("@/lib/server/storage-admin")
  const finalized = await finalizeSignedUpload({
    storagePath: String(data.storagePath),
    userId: uid,
    contentType: String(data.contentType || "application/octet-stream"),
    expectedProductId: String(data.productId),
  })

  const product = await getProductById(String(data.productId))
  if (!product || product.userId !== uid) {
    return { ok: false as const, error: "Product not found" }
  }

  const existingImages = withIds(normalizeProductImages(product.images))
  const existingDocs = withIds(
    normalizeProductImages((product as { documents?: unknown }).documents)
  )
  const duplicate = [...existingImages, ...existingDocs].find(
    (item) => item.checksum && item.checksum === finalized.checksum
  )
  if (duplicate) {
    await ref.update({
      finalized: true,
      finalizedAt: new Date().toISOString(),
      mediaId: duplicate.id,
      url: duplicate.url,
      duplicate: true,
    })
    return {
      ok: true as const,
      productId: product.id!,
      mediaId: duplicate.id!,
      url: duplicate.url,
      duplicate: true,
      asDocument: existingDocs.some((d) => d.id === duplicate.id),
    }
  }

  const entry: ProductImageEntry = {
    id: `media_${randomBytes(8).toString("hex")}`,
    url: finalized.url,
    thumbnailUrl: finalized.thumbnailUrl,
    originalUrl: finalized.originalUrl,
    originalMimeType: finalized.originalMimeType,
    mediaCategory: (data.mediaCategory as ProductMediaCategory) || "product_photo",
    description: input.description,
    visibility: "private",
    mimeType: finalized.mimeType,
    originalName: String(data.fileName || "upload"),
    uploadedAt: new Date().toISOString(),
    source: "mcp_upload_session",
    checksum: finalized.checksum,
    sizeBytes: finalized.sizeBytes,
    width: finalized.width,
    height: finalized.height,
    tags: input.tags || [],
    isPrimary: false,
  }

  const asDoc =
    input.asDocument ||
    entry.mediaCategory === "receipt" ||
    entry.mediaCategory === "invoice" ||
    entry.mediaCategory === "warranty" ||
    entry.mediaCategory === "contract" ||
    String(data.kind) === "receipts"

  if (asDoc) {
    const docs = withIds(
      normalizeProductImages((product as { documents?: unknown }).documents)
    )
    docs.push(entry)
    await updateProductDoc(product.id!, { documents: docs })
  } else {
    let images = withIds(normalizeProductImages(product.images))
    images.push(entry)
    if (input.setPrimary) {
      images = images.map((i) => ({
        ...i,
        isPrimary: i.id === entry.id,
      }))
    } else if (!images.some((i) => i.isPrimary)) {
      const best = pickPrimaryProductImage(images)
      if (best) {
        images = images.map((i) => ({
          ...i,
          isPrimary: i.id === best.id || i.url === best.url,
        }))
      }
    }
    await updateProductDoc(product.id!, { images })
  }

  await ref.update({
    finalized: true,
    finalizedAt: new Date().toISOString(),
    mediaId: entry.id,
    url: entry.url,
  })

  return {
    ok: true as const,
    productId: product.id!,
    mediaId: entry.id!,
    url: entry.url,
    asDocument: asDoc,
  }
}

export async function reorderProductImages(
  uid: string,
  input: { productId?: string; query?: string; mediaIds: string[] }
) {
  const q = input.productId || input.query
  if (!q?.trim()) return { ok: false as const, error: "productId or query required" }
  if (!input.mediaIds?.length) {
    return { ok: false as const, error: "mediaIds required" }
  }
  const product = await resolveOwnedProduct(uid, q)
  if (!product?.id) return { ok: false as const, error: "Product not found" }
  const images = withIds(normalizeProductImages(product.images))
  const byId = new Map(images.map((img) => [img.id!, img]))
  const ordered: ProductImageEntry[] = []
  for (const id of input.mediaIds) {
    const found = byId.get(id)
    if (!found) return { ok: false as const, error: `Unknown mediaId ${id}` }
    ordered.push(found)
    byId.delete(id)
  }
  for (const leftover of images) {
    if (leftover.id && byId.has(leftover.id)) ordered.push(leftover)
  }
  await updateProductDoc(product.id, { images: ordered })
  return {
    ok: true as const,
    productId: product.id,
    mediaIds: ordered.map((i) => i.id!).filter(Boolean),
  }
}

export async function cacheExternalProductImages(
  uid: string,
  input: { productId?: string; query?: string; dryRun?: boolean }
) {
  const q = input.productId || input.query
  if (!q?.trim()) return { ok: false as const, error: "productId or query required" }
  const product = await resolveOwnedProduct(uid, q)
  if (!product?.id) return { ok: false as const, error: "Product not found" }
  const images = withIds(normalizeProductImages(product.images))
  const external = images.filter((img) => isExternalImageUrl(img.url))
  const dryRun = input.dryRun !== false
  if (dryRun) {
    return {
      ok: true as const,
      dryRun: true,
      productId: product.id,
      externalCount: external.length,
      proposals: external.map((img) => ({
        mediaId: img.id,
        url: img.url,
        action: "download_into_storage",
      })),
    }
  }

  const next = [...images]
  const results: Array<{ mediaId?: string; ok: boolean; error?: string }> = []
  for (let i = 0; i < next.length; i++) {
    const img = next[i]
    if (!isExternalImageUrl(img.url)) continue
    try {
      const { buffer, contentType, originalName } = await bufferFromSource(img.url, false)
      const stored = await uploadUserAssetDetailed({
        buffer,
        contentType,
        originalName,
        userId: uid,
        kind: "images",
        productId: product.id,
      })
      next[i] = {
        ...img,
        sourceUrl: img.sourceUrl || img.url,
        url: stored.url,
        thumbnailUrl: stored.thumbnailUrl,
        originalUrl: stored.originalUrl,
        originalMimeType: stored.originalMimeType,
        mimeType: stored.mimeType,
        checksum: stored.checksum,
        sizeBytes: stored.sizeBytes,
        width: stored.width,
        height: stored.height,
        uploadedAt: img.uploadedAt || new Date().toISOString(),
        source: img.source || "url_cache",
      }
      results.push({ mediaId: img.id, ok: true })
    } catch (e) {
      results.push({
        mediaId: img.id,
        ok: false,
        error: e instanceof Error ? e.message : "cache failed",
      })
    }
  }
  await updateProductDoc(product.id, { images: next })
  return {
    ok: true as const,
    dryRun: false,
    productId: product.id,
    cached: results.filter((r) => r.ok).length,
    results,
    primaryImageUrl: pickPrimaryProductImage(next)?.url || null,
  }
}

export async function auditProductImages(
  uid: string,
  input: { productId?: string; query?: string } = {}
) {
  const products = input.productId || input.query
    ? [await resolveOwnedProduct(uid, input.productId || input.query || "")]
    : await listProductsByUser(uid)
  const rows = []
  for (const product of products) {
    if (!product?.id || product.userId !== uid) continue
    const images = normalizeProductImages(product.images)
    const primary = pickPrimaryProductImage(images)
    const issues: string[] = []
    if (images.length === 0) issues.push("no_photos")
    if (images.some((img) => isExternalImageUrl(img.url))) issues.push("external_urls")
    if (
      primary &&
      (primary.mediaCategory === "receipt" ||
        primary.mediaCategory === "invoice" ||
        primary.mediaCategory === "serial_label")
    ) {
      issues.push("document_used_as_thumbnail")
    }
    if (issues.length) {
      rows.push({
        productId: product.id,
        name: product.name,
        brand: product.brand,
        imageCount: images.length,
        primaryUrl: primary?.url || null,
        issues,
      })
    }
  }
  return { ok: true as const, count: rows.length, products: rows }
}

/** Browser URL import: download, validate bytes, store preview + thumbnail. */
export async function importUserAssetFromUrl(
  uid: string,
  input: {
    url: string
    folder: "products" | "receipts"
    productId?: string
    receiptId?: string
  }
) {
  const source = input.url.trim()
  if (!source) return { ok: false as const, error: "url is required" }
  if (!input.productId && !input.receiptId) {
    return { ok: false as const, error: "productId or receiptId is required" }
  }
  if (input.productId) {
    const product = await getProductById(input.productId)
    // New products allocate a client entity id before the Firestore doc exists.
    if (product && product.userId !== uid) {
      return { ok: false as const, error: "Product not found" }
    }
  }
  try {
    const { buffer, contentType, originalName } = await bufferFromSource(
      source,
      input.folder === "receipts"
    )
    const stored = await uploadUserAssetDetailed({
      buffer,
      contentType,
      originalName,
      userId: uid,
      kind: input.folder === "receipts" ? "receipts" : "images",
      productId: input.productId,
      receiptId: input.receiptId,
    })
    return {
      ok: true as const,
      ...stored,
      sourceUrl: source.startsWith("http") && !isTemporaryHostedFileUrl(source) ? source : undefined,
    }
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Could not import image URL",
    }
  }
}
