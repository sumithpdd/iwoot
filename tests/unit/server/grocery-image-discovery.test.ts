import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { discoverGroceryProductImage } from "@/lib/server/grocery-image-discovery"

describe("grocery image discovery", () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it("marks a barcode image as exact", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          product: {
            image_front_url: "https://images.openfoodfacts.org/images/products/570/milk.jpg",
          },
        }),
      })
    )
    const result = await discoverGroceryProductImage({
      userId: "u1",
      schemaVersion: 1,
      key: "g:milk",
      name: "ØKO ARLA SØDMÆLK 1L",
      barcode: "5700426101019",
    })
    expect(result?.matchType).toBe("exact")
    expect(result?.source).toBe("open_food_facts")
  })

  it("falls back to a representative Commons image when packaging is unconfirmed", async () => {
    vi.stubGlobal("fetch", vi.fn())
    const result = await discoverGroceryProductImage({
      userId: "u1",
      schemaVersion: 1,
      key: "g:juice",
      name: "FRISK PRESSET 0,5 L",
      nameEn: "Freshly pressed juice 500 ml",
    })
    expect(result?.matchType).toBe("representative")
    expect(result?.source).toBe("wikimedia_commons")
    expect(result?.imageUrl).toContain("Fresh_juice")
    expect(fetch).not.toHaveBeenCalled()
  })
})
