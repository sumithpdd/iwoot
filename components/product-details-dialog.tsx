"use client"

import { useCallback, useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { NotesWorkspace } from "@/components/notes-workspace"
import { TagChips } from "@/components/tag-chips"
import { MarkdownView } from "@/components/markdown-view"
import { ProductDescriptionDisplay } from "@/components/product-description-display"
import PriceHistoryComponent from "@/components/price-history"
import { useAuth } from "@/lib/auth-context"
import { TagService } from "@/lib/services/tag.service"
import { ProjectService } from "@/lib/services/project.service"
import type { HaveProduct, Product, WantProduct } from "@/lib/types/product"
import type { UserTag } from "@/lib/types/tag"
import { useToast } from "@/hooks/use-toast"
import { normalizeProductImages } from "@/lib/utils/product-images"
import { pickPrimaryProductImage, productImageDisplaySrc } from "@/lib/utils/product-thumbnail"
import { offerUnavailabilityReason, stockLabel } from "@/lib/utils/price-availability"
import type { PriceBenchmark } from "@/lib/types/want-research"
import Image from "next/image"

export default function ProductDetailsDialog({
  product,
  open,
  onClose,
  onEdit,
}: {
  product: Product | null
  open: boolean
  onClose: () => void
  onEdit: (product: Product) => void
}) {
  const { user } = useAuth()
  const { toast } = useToast()
  const getToken = useCallback(
    () => user?.getIdToken() ?? Promise.resolve(null),
    [user]
  )
  const [tags, setTags] = useState<UserTag[]>([])
  const [price, setPrice] = useState<Record<string, unknown> | null>(null)
  const [activity, setActivity] = useState<Array<Record<string, unknown>>>([])
  const [watches, setWatches] = useState<Array<Record<string, unknown>>>([])

  useEffect(() => {
    if (!open || !user || !product?.id) return
    void TagService.list(getToken).then((result) => setTags(result.tags || []))
    void ProjectService.priceHistory(getToken, product.id).then(setPrice).catch(() => setPrice(null))
    void ProjectService.activity(getToken, product.id)
      .then((result) => setActivity(result.events || []))
      .catch(() => setActivity([]))
    void ProjectService.watches(getToken, product.id)
      .then((result) => setWatches((result.watches as Array<Record<string, unknown>>) || []))
      .catch(() => setWatches([]))
  }, [open, user, product?.id, getToken])

  if (!product) return null
  const images = normalizeProductImages(product.images)
  const primary = pickPrimaryProductImage(images)
  const have = product.type === "have" ? (product as HaveProduct) : null
  const want = product.type === "want" ? (product as WantProduct) : null

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex h-[min(95dvh,960px)] max-h-[95dvh] w-[min(96vw,1100px)] max-w-[1100px] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-4 py-4 sm:px-6">
          <DialogTitle className="text-xl sm:text-2xl">
            {product.brand} {product.name}
          </DialogTitle>
          <DialogDescription>
            {product.type === "have" ? "Owned product" : "Wanted product"} · details, research, prices and history
          </DialogDescription>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <TagChips tagIds={product.tagIds} tags={tags} />
            <Button type="button" size="sm" onClick={() => onEdit(product)}>
              Edit fields
            </Button>
            {product.id && tags.length > 0 && (
              <select
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                defaultValue=""
                aria-label="Assign tag"
                onChange={(e) => {
                  const tagId = e.target.value
                  if (!tagId || !product.id) return
                  void TagService.assign(getToken, {
                    tagId,
                    targetType: "product",
                    targetId: product.id,
                  })
                    .then(() =>
                      toast({ title: "Tag assigned", description: "Reload the product to refresh chips." })
                    )
                    .catch((error) =>
                      toast({
                        title: "Could not assign tag",
                        description: error instanceof Error ? error.message : "Assign failed",
                        variant: "destructive",
                      })
                    )
                }}
              >
                <option value="">Assign tag…</option>
                {tags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.displayName}
                  </option>
                ))}
              </select>
            )}
          </div>
        </DialogHeader>
        <Tabs defaultValue="overview" className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 sm:px-6">
          <TabsList className="mt-3 flex h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="research">Research & Notes</TabsTrigger>
            <TabsTrigger value="prices">Price History</TabsTrigger>
            <TabsTrigger value="media">Images & Documents</TabsTrigger>
            <TabsTrigger value="purchase">Purchase & Warranty</TabsTrigger>
            <TabsTrigger value="selling">Selling</TabsTrigger>
            <TabsTrigger value="activity">Activity History</TabsTrigger>
          </TabsList>
          <div className="min-h-0 flex-1 overflow-y-auto py-4">
            <TabsContent value="overview" className="mt-0 space-y-4">
              {primary && (
                <div className="relative h-56 w-full overflow-hidden rounded-lg bg-muted">
                  <Image
                    src={productImageDisplaySrc(primary)}
                    alt={product.name}
                    fill
                    className="object-contain"
                    unoptimized
                  />
                </div>
              )}
              <ProductDescriptionDisplay html={product.description} mode="block" />
              {product.notesPreview && (
                <p className="text-sm text-muted-foreground">{product.notesPreview}</p>
              )}
              {product.catalogueImageProvenance && (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  {product.catalogueImageProvenance}
                </p>
              )}
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>Model: {product.model || "—"}</div>
                <div>SKU: {product.sku || "—"}</div>
                <div>Condition: {product.condition || "—"}</div>
                <div>Serial: {product.serialNumber || "not recorded"}</div>
              </dl>
            </TabsContent>
            <TabsContent value="research" className="mt-0">
              {product.id && <NotesWorkspace entityType="product" entityId={product.id} />}
            </TabsContent>
            <TabsContent value="prices" className="mt-0 space-y-4">
              {product.id && (
                <PriceHistoryComponent
                  productId={product.id}
                  priceHistory={product.priceHistory || []}
                  currentPrice={want?.currentPrice}
                  originalPrice={product.originalPrice}
                  website={product.website}
                />
              )}
              <div className="space-y-2 text-sm">
                <p className="font-medium">Currently available deals</p>
                {Array.isArray(price?.currentlyAvailable) &&
                (price?.currentlyAvailable as unknown[]).length > 0 ? (
                  <ul className="space-y-1">
                    {(price?.currentlyAvailable as Array<Record<string, unknown>>).map((row) => (
                      <li key={String(row.id)}>
                        {String(row.venue)} · £{String(row.priceGbp ?? "—")} ·{" "}
                        {stockLabel(row as PriceBenchmark)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No currently available verified deal.</p>
                )}
                <p className="font-medium">Historical or unavailable offers</p>
                {Array.isArray(price?.historicalOrUnavailable) &&
                (price?.historicalOrUnavailable as unknown[]).length > 0 ? (
                  <ul className="space-y-1 text-muted-foreground">
                    {(price?.historicalOrUnavailable as Array<Record<string, unknown>>).map((row) => (
                      <li key={String(row.id)}>
                        {String(row.venue)} · £{String(row.priceGbp ?? "—")} ·{" "}
                        {offerUnavailabilityReason(row as PriceBenchmark) ||
                          stockLabel(row as PriceBenchmark)}{" "}
                        · not a current deal
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">None recorded.</p>
                )}
                <p className="font-medium">Price watches</p>
                {watches.length === 0 ? (
                  <p className="text-muted-foreground">No watches.</p>
                ) : (
                  <ul className="space-y-1">
                    {watches.map((watch) => (
                      <li key={String(watch.id)}>
                        Target £{String(watch.targetPrice ?? "—")} ·{" "}
                        {watch.kind === "user_requested"
                          ? "user-requested restock notification"
                          : "IWOOT-managed watch"}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </TabsContent>
            <TabsContent value="media" className="mt-0">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {images.map((image, index) => (
                  <div key={`${image.url}-${index}`} className="space-y-1">
                    <div className="relative h-28 overflow-hidden rounded border">
                      <Image
                        src={productImageDisplaySrc(image)}
                        alt={image.description || product.name}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {image.mediaCategory || "photo"}
                    </p>
                  </div>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="purchase" className="mt-0 space-y-2 text-sm">
              <p>Purchase / listed date: {product.dateUnknown || !product.date ? "unknown" : product.date}</p>
              {have && (
                <>
                  <p>Bought: {have.priceBoughtUnknown ? "unknown" : `£${have.priceBought.toFixed(2)}`}</p>
                  <p>Location: {have.purchaseLocation || "—"}</p>
                  <p>Receipt: {have.receiptId || "—"}</p>
                  <p>Purchase group: {have.purchaseGroupId || "—"}</p>
                  <p>Warranty expiry: {have.warrantyExpiry || "not recorded"}</p>
                </>
              )}
              {want && (
                <>
                  <p>Target price: {want.targetPrice != null ? `£${want.targetPrice}` : "—"}</p>
                  <p>Current price: {want.currentPrice != null ? `£${want.currentPrice}` : "—"}</p>
                </>
              )}
            </TabsContent>
            <TabsContent value="selling" className="mt-0 space-y-2 text-sm">
              {have ? (
                <>
                  <p>Listing status: {have.listingStatus || "not_listed"}</p>
                  <p>Disposition: {have.disposition || "kept"}</p>
                  <p>Platforms: {(have.listingPlatforms || []).join(", ") || "—"}</p>
                </>
              ) : (
                <p>Selling details apply to owned items.</p>
              )}
            </TabsContent>
            <TabsContent value="activity" className="mt-0 space-y-3">
              {(product.historyEvents || []).map((event) => (
                <div key={event.id} className="rounded border p-2 text-sm">
                  <div className="font-medium">{event.type}</div>
                  <div>{event.summary}</div>
                  <div className="text-xs text-muted-foreground">
                    {event.at} · {event.source}
                  </div>
                </div>
              ))}
              {activity.map((event) => (
                <div key={String(event.id)} className="rounded border p-2 text-sm">
                  <div className="font-medium">{String(event.action)}</div>
                  <div>{String(event.summary)}</div>
                  <div className="text-xs text-muted-foreground">{String(event.createdAt)}</div>
                </div>
              ))}
              {product.notes && (
                <div>
                  <p className="mb-2 text-sm font-medium">Legacy notes snapshot preview</p>
                  <MarkdownView markdown={product.notesLegacySnapshot || product.notes} />
                </div>
              )}
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
