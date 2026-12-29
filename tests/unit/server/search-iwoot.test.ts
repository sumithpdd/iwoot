import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeHaveProduct, TEST_UID } from "@/tests/fixtures/products"
import type { Receipt } from "@/lib/types/receipt"

vi.mock("server-only", () => ({}))

vi.mock("@/lib/server/repositories/products.repository", () => ({
  listProductsByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/receipts.repository", () => ({
  listReceiptsByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/stores.repository", () => ({
  listStoresByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/brands.repository", () => ({
  listBrandsByUser: vi.fn(),
}))
vi.mock("@/lib/server/grocery-catalogue", () => ({
  enrichReceiptsWithCatalogueThumbs: vi.fn(async (_uid: string, receipts: unknown) => receipts),
}))
vi.mock("@/lib/server/repositories/notes.repository", () => ({
  listNotesByUser: vi.fn().mockResolvedValue([]),
}))
vi.mock("@/lib/server/repositories/tags.repository", () => ({
  listTagsByUser: vi.fn().mockResolvedValue([]),
}))

import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import { listStoresByUser } from "@/lib/server/repositories/stores.repository"
import { listBrandsByUser } from "@/lib/server/repositories/brands.repository"
import { listNotesByUser } from "@/lib/server/repositories/notes.repository"
import { listTagsByUser } from "@/lib/server/repositories/tags.repository"
import { searchIwoot } from "@/lib/server/search-iwoot"

const receipt: Receipt = {
  id: "r1",
  receiptNumber: "2105-51-773-5",
  storeName: "Føtex Valby",
  receiptDate: "2026-12-23",
  userId: TEST_UID,
  kind: "grocery",
  totalAmount: 2.2,
  originalCurrency: "DKK",
  items: [
    {
      id: "1",
      productId: "g:mandler",
      name: "Salling mandler 200 g",
      nameEn: "Salling almonds 200 g",
      quantity: 1,
      discountedPrice: 19.69,
      category: "snacks",
    },
  ],
}

describe("searchIwoot", () => {
  beforeEach(() => {
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeHaveProduct({ id: "arc", name: "Arc", brand: "Sonos" }),
    ])
    vi.mocked(listReceiptsByUser).mockResolvedValue([receipt])
    vi.mocked(listStoresByUser).mockResolvedValue([])
    vi.mocked(listBrandsByUser).mockResolvedValue([])
    vi.mocked(listNotesByUser).mockResolvedValue([])
    vi.mocked(listTagsByUser).mockResolvedValue([])
  })

  it("returns grocery hits for almonds and not unrelated Sonos assets", async () => {
    const result = await searchIwoot(TEST_UID, { query: "almonds" })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.groceryIntent).toBe(true)
    expect(result.hits.some((h) => h.entityType === "grocery")).toBe(true)
    expect(result.hits.some((h) => h.entityType === "have")).toBe(false)
    expect(result.hits.some((h) => h.source === "2105-51-773-5")).toBe(true)
  })

  it("returns the Føtex receipt for a store and date question", async () => {
    const result = await searchIwoot(TEST_UID, {
      query: "What did I purchase from Føtex Valby on 23 December?",
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.hits.some((h) => h.source === "2105-51-773-5" || h.id === "r1")).toBe(true)
  })

  it("paginates unified search results", async () => {
    const result = await searchIwoot(TEST_UID, { query: "Sonos Arc", limit: 1, offset: 0 })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.limit).toBe(1)
    expect(result.hits.length).toBeLessThanOrEqual(1)
    expect(result.totalMatched).toBeGreaterThanOrEqual(result.hits.length)
  })
})
