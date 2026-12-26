import "server-only"
import { createHash, randomUUID } from "crypto"
import { getAdminBucket } from "@/lib/server/firebase-admin"
import { safeStorageId } from "@/lib/utils/client-entity-id"
import { assertImageOrPdfMagic } from "@/lib/utils/file-magic"

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_PDF_BYTES = 10 * 1024 * 1024
const SIGNED_UPLOAD_TTL_MS = 15 * 60 * 1000

export type UserAssetKind = "images" | "receipts"

function assertAllowedFile(contentType: string, buffer: Buffer, kind: UserAssetKind) {
  const isPdf = contentType === "application/pdf"
  const isImage = contentType.startsWith("image/")
  if (kind === "images" && !isImage) {
    throw new Error("File must be an image")
  }
  if (kind === "receipts" && !isImage && !isPdf) {
    throw new Error("Receipt file must be an image or PDF")
  }
  const max = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES
  if (buffer.length > max) {
    throw new Error(isPdf ? "PDF must be less than 10MB" : "Image size must be less than 5MB")
  }
  assertImageOrPdfMagic(buffer, kind === "receipts")
}

function objectPath(params: {
  userId: string
  kind: UserAssetKind
  originalName: string
  productId?: string
  receiptId?: string
}): string {
  const userId = safeStorageId(params.userId)
  const safeName = params.originalName.replace(/[^a-zA-Z0-9.-]/g, "_")
  const fileName = `${Date.now()}-${safeName}`
  if (params.productId) {
    const productId = safeStorageId(params.productId)
    return `users/${userId}/products/${productId}/${params.kind}/${fileName}`
  }
  if (params.receiptId) {
    const receiptId = safeStorageId(params.receiptId)
    return `users/${userId}/receipts/${receiptId}/${fileName}`
  }
  throw new Error("productId or receiptId is required")
}

function publicDownloadUrl(bucketName: string, path: string, token: string): string {
  const encoded = encodeURIComponent(path)
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encoded}?alt=media&token=${token}`
}

export async function uploadUserAsset(params: {
  buffer: Buffer
  contentType: string
  originalName: string
  userId: string
  kind: UserAssetKind
  productId?: string
  receiptId?: string
}): Promise<string> {
  const { buffer, contentType, originalName, userId, kind, productId, receiptId } = params
  assertAllowedFile(contentType, buffer, kind)
  if (!productId && !receiptId) {
    throw new Error("productId or receiptId is required")
  }

  const path = objectPath({
    userId,
    kind,
    originalName,
    productId,
    receiptId,
  })
  const bucket = getAdminBucket()
  const file = bucket.file(path)
  const downloadToken = randomUUID()

  await file.save(buffer, {
    metadata: {
      contentType,
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
      },
    },
  })

  return publicDownloadUrl(bucket.name, path, downloadToken)
}

/** @deprecated Use uploadUserAsset — kept for a short transition */
export async function uploadImageBuffer(params: {
  buffer: Buffer
  contentType: string
  originalName: string
  userId: string
  folder: "products" | "receipts"
  productId?: string
  receiptId?: string
}): Promise<string> {
  return uploadUserAsset({
    buffer: params.buffer,
    contentType: params.contentType,
    originalName: params.originalName,
    userId: params.userId,
    kind: params.folder === "receipts" ? "receipts" : "images",
    productId: params.productId,
    receiptId: params.receiptId,
  })
}

export function storagePathFromDownloadUrl(imageUrl: string): string {
  const url = new URL(imageUrl)
  const marker = "/o/"
  const idx = url.pathname.indexOf(marker)
  if (idx === -1) {
    throw new Error("Invalid image URL format")
  }
  return decodeURIComponent(url.pathname.slice(idx + marker.length))
}

export function storagePathOwnedByUser(path: string, userId: string): boolean {
  return (
    path.startsWith(`users/${userId}/`) ||
    path.startsWith(`products/${userId}/`) ||
    path.startsWith(`receipts/${userId}/`)
  )
}

export async function deleteImageByUrl(imageUrl: string): Promise<void> {
  const decodedPath = storagePathFromDownloadUrl(imageUrl)
  const bucket = getAdminBucket()
  await bucket.file(decodedPath).delete({ ignoreNotFound: true })
}

/**
 * Short-lived V4 signed URL for clients that cannot send binary through MCP.
 * Caller must PUT raw bytes with the same Content-Type, then finalizeSignedUpload.
 */
export async function createSignedUploadUrl(params: {
  userId: string
  productId: string
  kind: UserAssetKind
  originalName: string
  contentType: string
}): Promise<{ uploadUrl: string; storagePath: string; expiresAt: string }> {
  const contentType = params.contentType.trim() || "application/octet-stream"
  // Size checked on finalize; type allowed for images/receipts
  if (params.kind === "images" && !contentType.startsWith("image/")) {
    throw new Error("File must be an image")
  }
  if (
    params.kind === "receipts" &&
    !contentType.startsWith("image/") &&
    contentType !== "application/pdf"
  ) {
    throw new Error("Receipt file must be an image or PDF")
  }

  const storagePath = objectPath({
    userId: params.userId,
    kind: params.kind,
    originalName: params.originalName,
    productId: params.productId,
  })
  const bucket = getAdminBucket()
  const file = bucket.file(storagePath)
  const expires = Date.now() + SIGNED_UPLOAD_TTL_MS
  const [uploadUrl] = await file.getSignedUrl({
    version: "v4",
    action: "write",
    expires,
    contentType,
  })
  return {
    uploadUrl,
    storagePath,
    expiresAt: new Date(expires).toISOString(),
  }
}

/** After client PUT to signed URL: verify object, attach download token, return public URL. */
export async function finalizeSignedUpload(params: {
  storagePath: string
  userId: string
  contentType: string
}): Promise<{ url: string; checksum: string; sizeBytes: number }> {
  if (!storagePathOwnedByUser(params.storagePath, params.userId)) {
    throw new Error("Storage path does not belong to user")
  }
  const bucket = getAdminBucket()
  const file = bucket.file(params.storagePath)
  const [exists] = await file.exists()
  if (!exists) {
    throw new Error("Upload not found — PUT the file to the signed URL first")
  }
  const [buffer] = await file.download()
  const kind: UserAssetKind = params.storagePath.includes("/receipts/")
    ? "receipts"
    : "images"
  assertAllowedFile(params.contentType, buffer, kind)

  const downloadToken = randomUUID()
  await file.setMetadata({
    contentType: params.contentType,
    metadata: {
      firebaseStorageDownloadTokens: downloadToken,
    },
  })

  return {
    url: publicDownloadUrl(bucket.name, params.storagePath, downloadToken),
    checksum: createHash("sha256").update(buffer).digest("hex"),
    sizeBytes: buffer.length,
  }
}

function extFromContentType(contentType: string | undefined, fallbackUrl: string): string {
  const ct = (contentType || "").toLowerCase()
  if (ct.includes("png")) return "png"
  if (ct.includes("webp")) return "webp"
  if (ct.includes("gif")) return "gif"
  if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg"
  const path = fallbackUrl.split("?")[0] || ""
  const m = path.match(/\.(png|jpe?g|webp|gif)$/i)
  return m ? m[1].toLowerCase().replace("jpeg", "jpg") : "jpg"
}

/** Load image bytes from Storage (preferred) or HTTP for external URLs. */
export async function downloadImageBuffer(
  imageUrl: string,
  userId: string
): Promise<{ buffer: Buffer; contentType: string; ext: string }> {
  try {
    const path = storagePathFromDownloadUrl(imageUrl)
    if (storagePathOwnedByUser(path, userId)) {
      const bucket = getAdminBucket()
      const file = bucket.file(path)
      const [buffer] = await file.download()
      const [meta] = await file.getMetadata()
      const contentType = String(meta.contentType || "image/jpeg")
      return {
        buffer,
        contentType,
        ext: extFromContentType(contentType, imageUrl),
      }
    }
  } catch {
    // fall through to HTTP fetch (lookup / external URLs)
  }

  const res = await fetch(imageUrl)
  if (!res.ok) {
    throw new Error(`Failed to download image (${res.status})`)
  }
  const contentType = res.headers.get("content-type") || "image/jpeg"
  const buffer = Buffer.from(await res.arrayBuffer())
  return {
    buffer,
    contentType,
    ext: extFromContentType(contentType, imageUrl),
  }
}
