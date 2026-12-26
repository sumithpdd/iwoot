import type { ProductImageEntry } from "@/lib/types/product"
import { normalizeProductImages } from "@/lib/utils/product-images"
import {
  NON_THUMBNAIL_CATEGORIES,
  PRODUCT_THUMBNAIL_CATEGORIES,
} from "@/lib/utils/product-media-categories"

function isDocumentLike(entry: ProductImageEntry): boolean {
  const cat = entry.mediaCategory
  if (cat && NON_THUMBNAIL_CATEGORIES.has(cat)) return true
  const tags = (entry.tags || []).map((t) => t.toLowerCase())
  return tags.some((t) =>
    ["receipt", "invoice", "serial", "warranty", "label"].includes(t)
  )
}

function isPreferredPhoto(entry: ProductImageEntry): boolean {
  if (isDocumentLike(entry)) return false
  if (!entry.mediaCategory) return true
  return PRODUCT_THUMBNAIL_CATEGORIES.has(entry.mediaCategory)
}

/**
 * Best product-card thumbnail: prefer an explicit primary product photo,
 * then the first product-like photo. Receipts and serial labels are last.
 */
export function pickPrimaryProductImage(
  raw: unknown
): ProductImageEntry | null {
  const images = normalizeProductImages(raw)
  if (images.length === 0) return null

  const primary = images.find((img) => img.isPrimary)
  if (primary && isPreferredPhoto(primary)) return primary

  const photo = images.find(isPreferredPhoto)
  if (photo) return photo

  return images[0] ?? null
}

/** Card/list src: generated thumbnail when present, otherwise the display URL. */
export function productImageDisplaySrc(entry: ProductImageEntry | null | undefined): string {
  if (!entry) return ""
  return entry.thumbnailUrl || entry.url
}

export function isExternalImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false
    return !parsed.hostname.includes("firebasestorage.googleapis.com")
  } catch {
    return false
  }
}

export function isTemporaryHostedFileUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return (
      host.endsWith(".oaiusercontent.com") ||
      host.endsWith(".openai.com") ||
      host === "files.openai.com"
    )
  } catch {
    return false
  }
}
