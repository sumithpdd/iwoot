import "server-only"
import { catalogueAudit } from "@/lib/server/catalogue-audit"
import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import { isExternalImageUrl } from "@/lib/utils/product-thumbnail"
import { normalizeProductImages } from "@/lib/utils/product-images"
import { groceryPriceHistory } from "@/lib/utils/grocery-history"

/**
 * Read-only inventory of records that may need remediation.
 * Never writes. Production apply requires explicit user approval.
 */
export async function migrationDryRun(uid: string) {
  const [audit, products, receipts] = await Promise.all([
    catalogueAudit(uid, { dryRun: true }),
    listProductsByUser(uid),
    listReceiptsByUser(uid),
  ])

  const externalImages = products.flatMap((p) =>
    normalizeProductImages(p.images)
      .filter((img) => isExternalImageUrl(img.url))
      .map((img) => ({
        productId: p.id,
        name: `${p.brand} ${p.name}`,
        url: img.url,
        mediaId: img.id ?? null,
      }))
  )

  const groceryHits = groceryPriceHistory(receipts, {
    query: "almonds",
    period: "all",
  })

  const sonos = products.filter((p) => /sonos/i.test(`${p.brand} ${p.name}`))
  const missingSonosHints = ["Sub 4", "Era 300"].filter(
    (hint) => !sonos.some((p) => p.name.toLowerCase().includes(hint.toLowerCase()))
  )

  return {
    ok: true as const,
    dryRun: true,
    backupRequiredBeforeApply: true,
    productCount: products.length,
    receiptCount: receipts.length,
    externalImages,
    almondSearchHits: groceryHits.points.length,
    sonosRecords: sonos.map((p) => ({
      id: p.id,
      type: p.type,
      name: p.name,
      date: p.dateUnknown ? null : p.date,
    })),
    missingSonosHints,
    auditSummary: audit.summary,
    note: "No data was changed. Do not auto-create missing Sonos products without invoice evidence.",
  }
}
