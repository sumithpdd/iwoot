import type { ProductMediaCategory } from "@/lib/types/product"

export const PRODUCT_MEDIA_CATEGORIES = [
  "product_photo",
  "personal_photo",
  "packaging",
  "accessories",
  "serial_label",
  "receipt",
  "invoice",
  "warranty",
  "contract",
  "condition_evidence",
  "defect",
  "lifestyle",
  "ai_enhanced",
  "resale_photo",
  "other",
] as const

export const PRODUCT_MEDIA_CATEGORY_SET = new Set<ProductMediaCategory>(
  PRODUCT_MEDIA_CATEGORIES
)

/** Categories that may represent the owned item's appearance. */
export const PRODUCT_THUMBNAIL_CATEGORIES = new Set<ProductMediaCategory>([
  "product_photo",
  "personal_photo",
  "packaging",
  "lifestyle",
  "resale_photo",
])

/** Categories that must not become the default product-card thumbnail. */
export const NON_THUMBNAIL_CATEGORIES = new Set<ProductMediaCategory>([
  "receipt",
  "invoice",
  "serial_label",
  "warranty",
  "contract",
  "ai_enhanced",
])

export function isProductMediaCategory(
  value: unknown
): value is ProductMediaCategory {
  return (
    typeof value === "string" &&
    PRODUCT_MEDIA_CATEGORY_SET.has(value as ProductMediaCategory)
  )
}
