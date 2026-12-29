import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeHaveProduct, makeWantProduct, TEST_UID } from "@/tests/fixtures/products"
import type { StructuredNote } from "@/lib/types/note"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/server/repositories/tags.repository", () => ({
  listTagsByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/products.repository", () => ({
  listProductsByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/notes.repository", () => ({
  listNotesByUser: vi.fn(),
  listActivityEventsByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/receipts.repository", () => ({
  listReceiptsByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/price-watches.repository", () => ({
  listPriceWatchesByUser: vi.fn(),
}))

import { listTagsByUser } from "@/lib/server/repositories/tags.repository"
import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import {
  listActivityEventsByUser,
  listNotesByUser,
} from "@/lib/server/repositories/notes.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import { listPriceWatchesByUser } from "@/lib/server/repositories/price-watches.repository"
import { getProjectOverview } from "@/lib/server/resale/projects"

const tag = {
  id: "t1",
  ownerId: TEST_UID,
  schemaVersion: 1,
  displayName: "HomeEntertainment 2027 upgrade",
  slug: "homeentertainment-2027-upgrade",
  colour: "#4f46e5",
}

function note(overrides: Partial<StructuredNote> & { id: string }): StructuredNote {
  return {
    ownerId: TEST_UID,
    schemaVersion: 1,
    title: overrides.title || "Note",
    bodyMarkdown: overrides.bodyMarkdown || "",
    entityType: "product",
    entityId: overrides.entityId || "want-a5",
    noteType: "legacy",
    createdAt: "2026-12-28T22:09:18.706Z",
    updatedAt: "2026-12-28T22:09:18.706Z",
    eventDate: null,
    author: "migration",
    sourceType: "migration",
    sourceLinks: [],
    attachmentIds: [],
    tagIds: [],
    revisionNumber: 1,
    archived: false,
    pinned: false,
    ...overrides,
  }
}

describe("project overview", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listTagsByUser).mockResolvedValue([tag])
    vi.mocked(listReceiptsByUser).mockResolvedValue([])
    vi.mocked(listPriceWatchesByUser).mockResolvedValue([])
    vi.mocked(listActivityEventsByUser).mockResolvedValue([])
  })

  it("reads latest decisions from structured note bodies and attributes restock to the wanted A5", async () => {
    const owned = makeHaveProduct({
      id: "owned-a5",
      name: "Beosound A5",
      brand: "Bang & Olufsen",
      priceBought: 978.6,
      priceBoughtUnknown: false,
      tagIds: ["t1"],
      notes:
        "potential second A5: user reports requesting a restock notification. Decision: research only, no purchase until compatibility and benefit established.",
      notesLegacySnapshot:
        "potential second A5: user reports requesting a restock notification. Decision: research only, no purchase until compatibility and benefit established.",
    })
    const wanted = makeWantProduct({
      id: "want-a5",
      name: "Beosound A5 — second Nordic Weave speaker (stereo pair)",
      brand: "Bang & Olufsen",
      tagIds: ["t1"],
      currentPrice: 899,
      targetPrice: 799,
      notes:
        "## 28 December 2026 — Smart Home Sounds restock watch\nUser reports requesting back-in-stock email notification.",
      notesLegacySnapshot:
        "## 28 December 2026 — Smart Home Sounds restock watch\nUser reports requesting back-in-stock email notification.",
      priceBenchmarks: [
        {
          id: "b1",
          venue: "Smart Home Sounds",
          itemLabel: "Beosound A5 — from price, out of stock",
          priceGbp: 899,
          lastCheckedIso: "2026-12-28",
          stockStatus: "out_of_stock",
          notes: "out of stock",
        },
      ],
    })
    vi.mocked(listProductsByUser).mockResolvedValue([owned, wanted])
    vi.mocked(listNotesByUser).mockResolvedValue([
      note({
        id: "n-owned",
        entityId: "owned-a5",
        title: "potential second A5",
        bodyMarkdown:
          "Decision: research only, no purchase until compatibility and benefit established.",
        eventDate: "2026-12-12",
      }),
      note({
        id: "n-want",
        entityId: "want-a5",
        title: "Legacy note",
        bodyMarkdown:
          "## 28 December 2026 — Smart Home Sounds restock watch\nUser reports requesting back-in-stock email notification.",
      }),
    ])

    const overview = await getProjectOverview(TEST_UID, {
      query: "HomeEntertainment 2027 upgrade",
    })
    expect(overview.ok).toBe(true)
    if (!overview.ok) return
    expect(overview.latestDecisions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          preview: expect.stringMatching(/Decision: research only/i),
        }),
      ])
    )
    expect(overview.pendingStockAlerts).toEqual([
      expect.objectContaining({
        productId: "want-a5",
        kind: "user_requested",
        targetPrice: 799,
      }),
    ])
    expect(overview.currentlyAvailableDeals).toEqual([])
  })
})
