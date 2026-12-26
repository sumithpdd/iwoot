"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { HaveProduct, Product } from "@/lib/types/product"
import type { Receipt } from "@/lib/types/receipt"
import { isShoppingReceipt } from "@/lib/types/receipt"
import { normalizeProductImages } from "@/lib/utils/product-images"
import { isExternalImageUrl, pickPrimaryProductImage } from "@/lib/utils/product-thumbnail"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"

interface DataQualityCardProps {
  products: Product[]
  receipts: Receipt[]
}

function upcomingWarrantyCount(products: Product[], now = new Date()): number {
  const horizon = new Date(now)
  horizon.setDate(horizon.getDate() + 60)
  return products.filter((p) => {
    if (p.type !== "have" || !p.warrantyExpiry) return false
    const expiry = new Date(p.warrantyExpiry)
    return !Number.isNaN(expiry.getTime()) && expiry >= now && expiry <= horizon
  }).length
}

export default function DataQualityCard({ products, receipts }: DataQualityCardProps) {
  const have = products.filter(
    (p): p is HaveProduct => p.type === "have" && !p.archived
  )
  const missingPhotos = have.filter((p) => normalizeProductImages(p.images).length === 0).length
  const documentThumbs = have.filter((p) => {
    const primary = pickPrimaryProductImage(p.images)
    return (
      primary &&
      (primary.mediaCategory === "receipt" ||
        primary.mediaCategory === "invoice" ||
        primary.mediaCategory === "serial_label")
    )
  }).length
  const externalImages = have.filter((p) =>
    normalizeProductImages(p.images).some((img) => isExternalImageUrl(img.url))
  ).length
  const missingInvoices = have.filter((p) => {
    const docs = normalizeProductImages(p.documents)
    return !p.receiptId && docs.every((d) => d.mediaCategory !== "invoice" && d.mediaCategory !== "receipt")
  }).length
  const missingPurchase = have.filter((p) => p.dateUnknown || !p.date).length
  const shopping = receipts.filter(isShoppingReceipt)
  const unprocessed = shopping.filter((r) => !r.items?.length || r.processingStatus === "saved").length
  const unreconciled = shopping.filter(
    (r) => reconcileReceipt(r).processingStatus === "needs_review"
  ).length
  const selling = have.filter((p) => p.type === "have" && p.listingStatus === "selling").length
  const warranties = upcomingWarrantyCount(have)

  const rows = [
    ["Missing product photos", missingPhotos],
    ["Receipts used as thumbnails", documentThumbs],
    ["External image URLs", externalImages],
    ["Missing invoices", missingInvoices],
    ["Unprocessed receipts", unprocessed],
    ["Unreconciled grocery receipts", unreconciled],
    ["Missing purchase dates", missingPurchase],
    ["Warranties expiring in 60 days", warranties],
    ["Items being prepared for sale", selling],
  ] as const

  return (
    <Card>
      <CardHeader>
        <CardTitle>Data quality</CardTitle>
        <CardDescription>
          Actionable gaps from the current inventory. Counts are read-only.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
            <span>{label}</span>
            <span className="font-semibold">{value}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
