import type {
  ProductImageEntry,
  ProductMediaVisibility,
} from "@/lib/types/product"
import { isProductMediaCategory } from "@/lib/utils/product-media-categories"

const MAX_TAGS_PER_IMAGE = 20
const MAX_TAG_LENGTH = 50

function optionalString(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined
  const t = v.trim()
  return t || undefined
}

function optionalNumber(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined
}

function optionalBool(v: unknown): boolean | undefined {
  return typeof v === "boolean" ? v : undefined
}

function copyMediaMeta(
  from: Record<string, unknown>,
  to: ProductImageEntry
): void {
  const id = optionalString(from.id)
  if (id) to.id = id
  const cat = optionalString(from.mediaCategory)
  if (cat && isProductMediaCategory(cat)) {
    to.mediaCategory = cat
  }
  const description = optionalString(from.description)
  if (description) to.description = description
  const isPrimary = optionalBool(from.isPrimary)
  if (isPrimary !== undefined) to.isPrimary = isPrimary
  const mimeType = optionalString(from.mimeType)
  if (mimeType) to.mimeType = mimeType
  const originalName = optionalString(from.originalName)
  if (originalName) to.originalName = originalName
  const uploadedAt = optionalString(from.uploadedAt)
  if (uploadedAt) to.uploadedAt = uploadedAt
  const visibility = optionalString(from.visibility)
  if (visibility === "private" || visibility === "public") {
    to.visibility = visibility as ProductMediaVisibility
  }
  const source = optionalString(from.source)
  if (source) to.source = source
  const checksum = optionalString(from.checksum)
  if (checksum) to.checksum = checksum
  const sizeBytes = optionalNumber(from.sizeBytes)
  if (sizeBytes !== undefined) to.sizeBytes = sizeBytes
  const sourceUrl = optionalString(from.sourceUrl)
  if (sourceUrl) to.sourceUrl = sourceUrl
  const width = optionalNumber(from.width)
  if (width !== undefined) to.width = width
  const height = optionalNumber(from.height)
  if (height !== undefined) to.height = height
  const thumbnailUrl = optionalString(from.thumbnailUrl)
  if (thumbnailUrl) to.thumbnailUrl = thumbnailUrl
  const originalUrl = optionalString(from.originalUrl)
  if (originalUrl) to.originalUrl = originalUrl
  const originalMimeType = optionalString(from.originalMimeType)
  if (originalMimeType) to.originalMimeType = originalMimeType
}

/**
 * Normalizes legacy `string[]` or mixed API payloads into `{ url, tags? }[]`.
 * Preserves media metadata (id, category, checksum, …) when present.
 */
export function normalizeProductImages(raw: unknown): ProductImageEntry[] {
  if (!Array.isArray(raw)) return []
  const out: ProductImageEntry[] = []
  for (const item of raw) {
    if (typeof item === "string") {
      const url = item.trim()
      if (url) out.push({ url, tags: [] })
      continue
    }
    if (item && typeof item === "object" && "url" in item) {
      const obj = item as Record<string, unknown>
      const url = String(obj.url || "").trim()
      if (!url) continue
      let tags: string[] | undefined
      const rawTags = obj.tags
      if (Array.isArray(rawTags)) {
        const cleaned = rawTags
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean)
          .slice(0, MAX_TAGS_PER_IMAGE)
          .map((t) => t.slice(0, MAX_TAG_LENGTH))
        if (cleaned.length) tags = [...new Set(cleaned)]
      }
      const entry: ProductImageEntry = tags?.length
        ? { url, tags }
        : { url, tags: [] }
      copyMediaMeta(obj, entry)
      out.push(entry)
    }
  }
  return out
}

/** Drop empty tag arrays for smaller Firestore payloads; keep media metadata. */
export function compactImageEntries(
  entries: ProductImageEntry[]
): ProductImageEntry[] {
  return entries.map((e) => {
    const tags = e.tags?.filter((t) => t.trim().length > 0)
    const out: ProductImageEntry = tags?.length
      ? { url: e.url, tags }
      : { url: e.url }
    copyMediaMeta(e as unknown as Record<string, unknown>, out)
    return out
  })
}

export function sanitizeImageEntriesForSave(
  entries: ProductImageEntry[]
): ProductImageEntry[] | undefined {
  const compact = compactImageEntries(
    entries
      .map((e) => {
        const url = e.url.trim()
        if (!url) return null
        const tags = (e.tags || [])
          .map((t) => t.trim().slice(0, MAX_TAG_LENGTH))
          .filter(Boolean)
          .slice(0, MAX_TAGS_PER_IMAGE)
        const entry: ProductImageEntry = {
          url,
          tags: tags.length ? [...new Set(tags)] : [],
        }
        copyMediaMeta(e as unknown as Record<string, unknown>, entry)
        return entry
      })
      .filter((e): e is ProductImageEntry => e !== null)
  )
  return compact.length ? compact : undefined
}

/** Persist-ready list, or `undefined` if nothing to store. */
export function coerceProductImagesForPersist(
  raw: unknown
): ProductImageEntry[] | undefined {
  const n = normalizeProductImages(raw)
  if (n.length === 0) return undefined
  return compactImageEntries(n)
}
