import "server-only"
import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import { listNotesByUser } from "@/lib/server/repositories/notes.repository"
import { listPriceWatchesByUser } from "@/lib/server/repositories/price-watches.repository"
import { listActivityEventsByUser } from "@/lib/server/repositories/notes.repository"
import { findTagByName, listTags } from "@/lib/server/resale/tags"
import { estimateProjectBudget, withInferredTvAlternatives } from "@/lib/utils/project-budget"
import {
  cheapestAvailableDeal,
  isCurrentlyAvailableDeal,
  offerUnavailabilityReason,
  stockLabel,
} from "@/lib/utils/price-availability"
import { markdownPreview } from "@/lib/utils/markdown-preview"
import type { HaveProduct, Product, WantProduct } from "@/lib/types/product"
import { pickPrimaryProductImage, productImageDisplaySrc } from "@/lib/utils/product-thumbnail"

function productSummary(product: Product) {
  const thumb = pickPrimaryProductImage(product.images)
  return {
    id: product.id,
    type: product.type,
    name: product.name,
    brand: product.brand,
    model: product.model ?? null,
    tagIds: product.tagIds || [],
    alternativeGroupId: product.alternativeGroupId ?? null,
    notesPreview: product.notesPreview || markdownPreview(product.notes || ""),
    thumbnailUrl: thumb ? productImageDisplaySrc(thumb) : null,
    currentPrice:
      product.type === "want"
        ? (product as WantProduct).currentPrice ?? null
        : (product as HaveProduct).priceBoughtUnknown
          ? null
          : (product as HaveProduct).priceBought,
    targetPrice: product.type === "want" ? (product as WantProduct).targetPrice ?? null : null,
    ownershipStatus: product.ownershipStatus ?? (product.type === "have" ? "owned" : "researching"),
  }
}

function decisionPreview(notes: string): string | null {
  const match = notes.match(/decision[:\s—-]+([^\n]+)/i)
  return match ? match[0].trim().slice(0, 220) : null
}

function mentionsRestockRequest(notes: string): boolean {
  return /restock notification|restock watch|back[- ]in[- ]stock(?: email)? notification|notify me when|back in stock alert/i.test(
    notes
  )
}

function productNotesText(
  product: Product,
  notes: Array<{ archived?: boolean; entityType?: string; entityId?: string; bodyMarkdown?: string }>
): string {
  const structured = notes
    .filter(
      (note) =>
        !note.archived && note.entityType === "product" && note.entityId === product.id
    )
    .map((note) => note.bodyMarkdown || "")
    .join("\n")
  return `${product.notes || ""}\n${structured}`
}

export async function getProjectOverview(
  uid: string,
  input: { tagId?: string; query?: string }
) {
  const tags = await listTags(uid)
  const tag =
    (input.tagId && tags.tags.find((row) => row.id === input.tagId)) ||
    (input.query ? await findTagByName(uid, input.query) : null) ||
    tags.tags.find((row) =>
      input.query
        ? row.displayName.toLowerCase().includes(input.query.toLowerCase())
        : false
    )
  const [products, notes, receipts, watches, activity] = await Promise.all([
    listProductsByUser(uid),
    listNotesByUser(uid).catch(() => []),
    listReceiptsByUser(uid),
    listPriceWatchesByUser(uid).catch(() => []),
    listActivityEventsByUser(uid).catch(() => []),
  ])
  const marker = (input.query || tag?.displayName || "").trim()
  const pendingMigration = !tag && Boolean(marker)
  if (!tag && !pendingMigration) return { ok: false as const, error: "Project tag not found" }
  const projectProducts = tag
    ? products.filter((product) => (product.tagIds || []).includes(tag.id!))
    : products.filter((product) =>
        new RegExp(`project tag:\\s*${marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(
          `${product.notes || ""}\n${product.researchSummary || ""}`
        )
      )
  if (!tag && projectProducts.length === 0) {
    return { ok: false as const, error: "Project tag not found" }
  }
  const resolvedTag = tag || {
    id: `pending:${marker}`,
    ownerId: uid,
    schemaVersion: 1,
    displayName: marker,
    slug: marker.toLowerCase(),
    colour: "#4f46e5",
    description: "Preview from existing project-tag markers. The shared tag has not been created yet.",
  }
  const productIds = new Set(projectProducts.map((product) => product.id!))
  const projectNotes = notes.filter(
    (note) =>
      (tag && (note.tagIds || []).includes(tag.id!)) ||
      (note.entityType === "product" && productIds.has(note.entityId)) ||
      (tag && note.entityType === "project" && note.entityId === tag.id)
  )
  const groupedProducts = withInferredTvAlternatives(projectProducts)
  const owned = groupedProducts.filter((product) => product.type === "have")
  const planned = groupedProducts.filter(
    (product) => product.type === "want" && !product.alternativeGroupId
  )
  const alternatives = groupedProducts.filter((product) => product.alternativeGroupId)
  const forSale = owned.filter(
    (product) =>
      (product as HaveProduct).listingStatus === "selling" ||
      (product as HaveProduct).disposition === "selling"
  )
  const documents = projectProducts.flatMap((product) =>
    [...(product.images || []), ...((product as HaveProduct).documents || [])]
      .filter((entry) => typeof entry !== "string")
      .filter((entry) =>
        ["receipt", "invoice", "warranty", "contract"].includes(
          String((entry as { mediaCategory?: string }).mediaCategory || "")
        )
      )
      .map((entry) => ({
        productId: product.id,
        ...(entry as object),
      }))
  )
  const projectReceipts = receipts.filter(
    (receipt) =>
      (tag && (receipt.tagIds || []).includes(tag.id!)) ||
      projectProducts.some(
        (product) => product.type === "have" && (product as HaveProduct).receiptId === receipt.id
      )
  )
  const projectWatches = watches.filter(
    (watch) => watch.active && productIds.has(watch.productId)
  )
  const productsWithStructuredNotes = new Set(
    notes
      .filter((note) => note.entityType === "product")
      .map((note) => note.entityId)
  )
  const legacyNotes = projectProducts
    .filter(
      (product) =>
        product.notes?.trim() &&
        !product.notesLegacySnapshot &&
        !productsWithStructuredNotes.has(product.id!)
    )
    .map((product) => ({
      id: `legacy:${product.id}`,
      title: `${product.brand} ${product.name}`,
      bodyMarkdown: product.notes || "",
      eventDate: null as string | null,
      createdAt: product.updatedAt || "",
      noteType: "legacy" as const,
    }))
  const latestDecisions = [
    ...projectNotes
      .filter((note) => !note.archived)
      .map((note) => {
        const preview =
          note.noteType === "purchase_decision"
            ? markdownPreview(note.bodyMarkdown)
            : decisionPreview(note.bodyMarkdown)
        return preview
          ? {
              id: note.id,
              title: note.title,
              preview,
              at: note.eventDate || note.updatedAt || "",
            }
          : null
      })
      .filter((row): row is { id: string; title: string; preview: string; at: string } => Boolean(row)),
    ...legacyNotes
      .map((note) => {
        const preview = decisionPreview(note.bodyMarkdown)
        return preview
          ? { id: note.id, title: note.title, preview, at: note.createdAt }
          : null
      })
      .filter((row): row is { id: string; title: string; preview: string; at: string } => Boolean(row)),
  ]
    .sort((a, b) => (b.at || "").localeCompare(a.at || ""))
    .slice(0, 8)
  const timeline = [
    ...projectNotes.map((note) => ({
      kind: "note" as const,
      id: note.id,
      at: note.eventDate || note.createdAt || "",
      title: note.title,
      preview: markdownPreview(note.bodyMarkdown),
    })),
    ...legacyNotes.map((note) => ({
      kind: "legacy_note" as const,
      id: note.id,
      at: note.eventDate || note.createdAt || "",
      title: note.title,
      preview: markdownPreview(note.bodyMarkdown),
    })),
    ...activity
      .filter((event) => productIds.has(event.entityId) || (tag && event.entityId === tag.id))
      .map((event) => ({
        kind: "activity" as const,
        id: event.id,
        at: event.createdAt,
        title: event.summary,
        preview: event.action,
      })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  const outstandingTasks = [
    ...groupedProducts.flatMap((product) => {
      if (product.type !== "want") return []
      const want = product as WantProduct
      const tasks: Array<{ productId?: string; title: string; kind: string }> = []
      if (
        typeof want.currentPrice === "number" &&
        typeof want.targetPrice === "number" &&
        want.currentPrice > want.targetPrice
      ) {
        tasks.push({
          productId: product.id,
          title: `${product.brand} ${product.name} is £${want.currentPrice} against a £${want.targetPrice} target`,
          kind: "price_target",
        })
      }
      const blocked = (product.priceBenchmarks || []).find(
        (benchmark) => offerUnavailabilityReason(benchmark) === "out of stock"
      )
      if (blocked) {
        tasks.push({
          productId: product.id,
          title: `${product.brand} ${product.name} has an out-of-stock offer at ${blocked.venue}`,
          kind: "restock",
        })
      }
      return tasks
    }),
  ]

  const derivedStockAlerts = projectProducts
    .filter(
      (product) =>
        product.type === "want" && mentionsRestockRequest(productNotesText(product, notes))
    )
    .map((product) => ({
      id: `legacy-restock:${product.id}`,
      productId: product.id,
      kind: "user_requested" as const,
      source: "notes",
      title: `${product.brand} ${product.name}`,
      targetPrice: (product as WantProduct).targetPrice ?? null,
      note: "User reported requesting a restock notification. This is not an IWOOT-managed watch.",
    }))

  const wantedProducts = projectProducts.filter((product) => product.type === "want")
  const availableDeals = wantedProducts.flatMap((product) => {
    const deal = cheapestAvailableDeal(product.priceBenchmarks)
    return deal
      ? [
          {
            productId: product.id,
            name: `${product.brand} ${product.name}`,
            deal,
            currentlyAvailable: isCurrentlyAvailableDeal(deal),
            stockLabel: stockLabel(deal),
          },
        ]
      : []
  })
  const unavailableOffers = wantedProducts.flatMap((product) =>
    (product.priceBenchmarks || [])
      .filter((benchmark) => !isCurrentlyAvailableDeal(benchmark))
      .map((benchmark) => ({
        productId: product.id,
        name: `${product.brand} ${product.name}`,
        venue: benchmark.venue,
        priceGbp: benchmark.priceGbp,
        reason: offerUnavailabilityReason(benchmark),
        url: benchmark.url ?? null,
      }))
  )

  return {
    ok: true as const,
    pendingMigration,
    tag: resolvedTag,
    owned: owned.map(productSummary),
    planned: planned.map(productSummary),
    alternatives: alternatives.map(productSummary),
    forSale: forSale.map(productSummary),
    budget: estimateProjectBudget(groupedProducts),
    notes: [...projectNotes, ...legacyNotes].slice(0, 40),
    documents,
    receipts: projectReceipts.map((receipt) => ({
      id: receipt.id,
      storeName: receipt.storeName,
      receiptNumber: receipt.receiptNumber,
      receiptDate: receipt.receiptDateUnknown ? null : receipt.receiptDate,
    })),
    pendingStockAlerts: [...projectWatches, ...derivedStockAlerts],
    latestDecisions,
    outstandingTasks,
    researchTimeline: timeline.slice(0, 40),
    currentlyAvailableDeals: availableDeals,
    unavailableOffers,
  }
}

export async function getResearchTimeline(
  uid: string,
  input: { query?: string; productId?: string; tagId?: string }
) {
  if (input.tagId || input.query) {
    const overview = await getProjectOverview(uid, {
      tagId: input.tagId,
      query: input.query,
    })
    if (overview.ok && ((overview.researchTimeline || []).length > 0 || (overview.notes || []).length > 0)) {
      return {
        ok: true as const,
        timeline: overview.researchTimeline,
        notes: overview.notes,
      }
    }
  }
  const [notes, products] = await Promise.all([
    listNotesByUser(uid).catch(() => []),
    listProductsByUser(uid),
  ])
  const q = (input.query || "").toLowerCase()
  const legacy = products
    .filter((product) => {
      if (input.productId) return product.id === input.productId
      if (!q) return Boolean(product.notes)
      return `${product.brand} ${product.name} ${product.notes || ""}`.toLowerCase().includes(q)
    })
    .filter((product) => product.notes?.trim() && !product.notesLegacySnapshot)
    .filter(
      (product) =>
        !notes.some((note) => note.entityType === "product" && note.entityId === product.id)
    )
    .map((product) => ({
      id: `legacy:${product.id}`,
      title: `${product.brand} ${product.name}`,
      bodyMarkdown: product.notes || "",
      eventDate: null as string | null,
      createdAt: product.updatedAt,
    }))
  const filtered = [
    ...notes.filter((note) => {
      if (input.productId) return note.entityType === "product" && note.entityId === input.productId
      if (!input.query) return true
      return note.title.toLowerCase().includes(q) || note.bodyMarkdown.toLowerCase().includes(q)
    }),
    ...legacy,
  ]
  return {
    ok: true as const,
    timeline: filtered
      .sort((a, b) => (b.eventDate || b.createdAt || "").localeCompare(a.eventDate || a.createdAt || ""))
      .map((note) => ({
        kind: "note" as const,
        id: note.id,
        at: note.eventDate || note.createdAt || "",
        title: note.title,
        preview: markdownPreview(note.bodyMarkdown),
      })),
    notes: filtered,
  }
}
