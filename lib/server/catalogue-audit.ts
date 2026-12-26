import "server-only"
import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import type { HaveProduct, Product } from "@/lib/types/product"
import { htmlToPlainText } from "@/lib/utils/html-plain-text"
import { isExternalImageUrl, pickPrimaryProductImage } from "@/lib/utils/product-thumbnail"
import { normalizeProductImages } from "@/lib/utils/product-images"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"
import { summarizePurchaseGroups } from "@/lib/utils/purchase-bundle"
import { isShoppingReceipt } from "@/lib/types/receipt"

export interface CatalogueFinding {
  id: string
  entityType: "product" | "receipt"
  name: string
  issues: string[]
  evidence: string[]
  confidence: number
  suggestedActions: string[]
}

function createdDate(product: Product): string | null {
  return product.createdAt ? product.createdAt.slice(0, 10) : null
}

export async function catalogueAudit(
  uid: string,
  input: { dryRun?: boolean; includeArchived?: boolean } = {}
) {
  const [products, receipts] = await Promise.all([
    listProductsByUser(uid),
    listReceiptsByUser(uid),
  ])
  const active = input.includeArchived
    ? products
    : products.filter((p) => !(p as { archived?: boolean }).archived)

  const findings: CatalogueFinding[] = []

  for (const p of active) {
    const images = normalizeProductImages(p.images)
    const documents = normalizeProductImages(
      (p as { documents?: unknown }).documents
    )
    const primary = pickPrimaryProductImage(images)
    const issues: string[] = []
    const evidence: string[] = []
    const suggestedActions: string[] = []
    const plain = htmlToPlainText(p.description || "").trim()

    if (images.length === 0) {
      issues.push("no_photos")
      suggestedActions.push("attach_product_image or upload_product_image")
    }
    if (images.some((img) => isExternalImageUrl(img.url))) {
      issues.push("external_image_urls")
      evidence.push("One or more images are hotlinked outside Firebase Storage")
      suggestedActions.push("cache_external_product_images with dryRun first")
    }
    if (
      primary &&
      (primary.mediaCategory === "receipt" ||
        primary.mediaCategory === "invoice" ||
        primary.mediaCategory === "serial_label")
    ) {
      issues.push("document_used_as_thumbnail")
      suggestedActions.push("set_primary_product_image to a product photo")
    }
    if (!plain || plain.length < 40) issues.push(plain ? "thin_description" : "no_description")
    if (!p.model) issues.push("missing_model")
    if (!p.sku) issues.push("missing_sku")
    if (p.dateUnknown || !p.date) {
      issues.push("missing_purchase_date")
    }
    const created = createdDate(p)
    if (created && p.date && p.date.slice(0, 10) === created && p.type === "have") {
      issues.push("purchase_date_matches_record_creation")
      evidence.push(
        `Purchase date ${p.date} equals record createdAt ${created}. Confirm against the invoice before changing.`
      )
      suggestedActions.push(
        "update_product_purchase_details with the invoice date; do not invent a date"
      )
    }
    if (p.type === "have") {
      const h = p as HaveProduct
      if (!h.purchaseLocation && !h.storeId) issues.push("missing_purchase_location")
      if (!h.receiptId && documents.every((d) => d.mediaCategory !== "invoice" && d.mediaCategory !== "receipt")) {
        issues.push("missing_invoice")
      }
      if (!h.warrantyExpiry) issues.push("missing_warranty")
      if (!h.priceHistory?.length) issues.push("missing_price_history")
    }

    if (!issues.length) continue
    findings.push({
      id: p.id!,
      entityType: "product",
      name: `${p.brand} ${p.name}`,
      issues,
      evidence,
      confidence: 0.8,
      suggestedActions,
    })
  }

  const names = new Map<string, string[]>()
  for (const p of active) {
    const key = `${p.brand} ${p.name} ${p.model || ""}`.toLowerCase()
    names.set(key, [...(names.get(key) || []), p.id!])
  }
  for (const [key, ids] of names) {
    if (ids.length > 1) {
      findings.push({
        id: ids[0],
        entityType: "product",
        name: key,
        issues: ["possible_duplicate"],
        evidence: ids,
        confidence: 0.55,
        suggestedActions: ["Review before merging. Do not auto-merge."],
      })
    }
  }

  for (const receipt of receipts) {
    const recon = reconcileReceipt(receipt)
    const issues: string[] = []
    if (!receipt.items?.length) issues.push("unprocessed_receipt")
    if (isShoppingReceipt(receipt) && recon.processingStatus === "needs_review") {
      issues.push("unreconciled_receipt")
    }
    if (receipt.receiptDateUnknown || !receipt.receiptDate) {
      issues.push("missing_receipt_date")
    }
    if (!issues.length) continue
    findings.push({
      id: receipt.id!,
      entityType: "receipt",
      name: `${receipt.storeName} ${receipt.receiptNumber}`,
      issues,
      evidence: [
        `items=${receipt.items?.length ?? 0}`,
        `difference=${recon.differenceOriginal ?? "unknown"}`,
      ],
      confidence: 0.75,
      suggestedActions: ["process_receipt / reconcile_receipt"],
    })
  }

  const groups = summarizePurchaseGroups(active)
  return {
    ok: true as const,
    dryRun: input.dryRun !== false,
    totalProducts: active.length,
    findingCount: findings.length,
    summary: {
      noPhotos: findings.filter((f) => f.issues.includes("no_photos")).length,
      externalImages: findings.filter((f) => f.issues.includes("external_image_urls")).length,
      documentThumbnails: findings.filter((f) =>
        f.issues.includes("document_used_as_thumbnail")
      ).length,
      missingInvoices: findings.filter((f) => f.issues.includes("missing_invoice")).length,
      missingPurchaseDates: findings.filter((f) =>
        f.issues.includes("missing_purchase_date")
      ).length,
      unprocessedReceipts: findings.filter((f) =>
        f.issues.includes("unprocessed_receipt")
      ).length,
      unreconciledReceipts: findings.filter((f) =>
        f.issues.includes("unreconciled_receipt")
      ).length,
      warrantyGaps: findings.filter((f) => f.issues.includes("missing_warranty")).length,
      purchaseDateLooksLikeCreatedAt: findings.filter((f) =>
        f.issues.includes("purchase_date_matches_record_creation")
      ).length,
    },
    purchaseGroups: groups,
    findings,
    note: "Dry-run audit. No records were changed.",
  }
}
