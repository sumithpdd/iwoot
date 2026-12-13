import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  makeHaveProduct,
  makeWantProduct,
  TEST_UID,
} from "@/tests/fixtures/products"

vi.mock("@/lib/server/repositories/products.repository", () => ({
  getProductById: vi.fn(),
  listProductsByUser: vi.fn(),
  updateProductDoc: vi.fn(),
}))

vi.mock("@/lib/server/resale/have-products", () => ({
  upsertHaveProduct: vi.fn(),
}))

import { listProductsByUser } from "@/lib/server/repositories/products.repository"
import { auditInventory } from "@/lib/server/resale/product-inventory"

describe("auditInventory", () => {
  beforeEach(() => vi.clearAllMocks())

  it("flags missing photos and thin descriptions", async () => {
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeHaveProduct({
        id: "braun",
        name: "Series 5",
        brand: "Braun",
        images: [],
        description: "",
        notes: "£54.99 Amazon",
      }),
      makeHaveProduct({
        id: "nebula",
        name: "Cosmos Max",
        brand: "Nebula",
        priceBought: 899,
        priceBoughtUnknown: false,
        originalPrice: 899,
        images: [{ url: "https://example.com/a.jpg" }],
        description:
          "Detailed Nebula Cosmos Max 4K projector with purchase and resale notes for Gumtree.",
      }),
    ])

    const res = await auditInventory(TEST_UID, {})
    expect(res.ok).toBe(true)
    expect(res.summary.noPhotos).toBe(1)
    expect(res.gaps.map((g) => g.id)).toEqual(["braun"])
    expect(res.gaps[0]?.suggestedActions[0]).toMatch(/upload_product_image/)
  })

  it("flags wants that look owned", async () => {
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeWantProduct({
        id: "tv",
        name: "AU9000",
        brand: "Samsung",
        buyingStage: "bought",
        description: "short",
      }),
    ])
    const res = await auditInventory(TEST_UID, { type: "want" })
    expect(res.gaps[0]?.issues).toEqual(
      expect.arrayContaining(["want_may_be_owned", "no_photos"])
    )
    expect(res.gaps[0]?.suggestedActions.join(" ")).toMatch(
      /convert_want_to_have/
    )
  })
})
