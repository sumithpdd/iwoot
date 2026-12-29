import "server-only"
import {
  getProductById,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import { normalizeProductImages } from "@/lib/utils/product-images"
import { pickPrimaryProductImage } from "@/lib/utils/product-thumbnail"

/**
 * Reuse a catalogue product photo on a second wanted unit.
 * Does not copy serial number, condition, or purchase evidence.
 */
export async function reuseCatalogueProductImage(
  uid: string,
  input: { targetProductId: string; sourceProductId: string }
) {
  const [target, source] = await Promise.all([
    getProductById(input.targetProductId),
    getProductById(input.sourceProductId),
  ])
  if (!target || target.userId !== uid) {
    return { ok: false as const, error: "Target product not found" }
  }
  if (!source || source.userId !== uid) {
    return { ok: false as const, error: "Source product not found" }
  }
  const photo = pickPrimaryProductImage(source.images)
  if (!photo) return { ok: false as const, error: "Source product has no catalogue photo" }
  const existing = normalizeProductImages(target.images)
  const already = existing.some(
    (image) => image.url === photo.url || image.sourceUrl === photo.url
  )
  const images = already
    ? existing
    : [
        {
          ...photo,
          id: photo.id || `reuse-${source.id}`,
          isPrimary: existing.length === 0,
          source: "catalogue_reuse",
          description:
            photo.description ||
            `Catalogue photo reused from ${source.brand} ${source.name}. Not evidence of this unit's condition.`,
        },
        ...existing,
      ]
  await updateProductDoc(target.id!, {
    images,
    catalogueImageProductId: source.id,
    catalogueImageProvenance: `Catalogue photo reused from owned/catalogue product ${source.id} (${source.brand} ${source.name}). Condition and serial number were not copied.`,
  })
  return {
    ok: true as const,
    targetProductId: target.id,
    sourceProductId: source.id,
    provenance:
      "Catalogue image reused. This does not represent the second unit's condition or serial number.",
    copiedSerial: false,
    copiedCondition: false,
  }
}
