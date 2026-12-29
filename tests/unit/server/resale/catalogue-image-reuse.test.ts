import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeHaveProduct, makeWantProduct, TEST_UID } from "@/tests/fixtures/products"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/server/repositories/products.repository", () => ({
  getProductById: vi.fn(),
  updateProductDoc: vi.fn(),
}))

import {
  getProductById,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import { reuseCatalogueProductImage } from "@/lib/server/resale/catalogue-image-reuse"

describe("reuseCatalogueProductImage", () => {
  beforeEach(() => {
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)
  })

  it("reuses the catalogue photo without copying serial or condition", async () => {
    vi.mocked(getProductById)
      .mockResolvedValueOnce(
        makeWantProduct({
          id: "want-a5",
          name: "A5 second",
          brand: "Bang & Olufsen",
          images: [],
        })
      )
      .mockResolvedValueOnce(
        makeHaveProduct({
          id: "have-a5",
          name: "A5",
          brand: "Bang & Olufsen",
          serialNumber: "37763776",
          condition: "excellent",
          images: [
            {
              url: "https://example.com/a5.jpg",
              mediaCategory: "product_photo",
              isPrimary: true,
            },
          ],
        })
      )
    const result = await reuseCatalogueProductImage(TEST_UID, {
      targetProductId: "want-a5",
      sourceProductId: "have-a5",
    })
    expect(result.ok).toBe(true)
    expect(result.copiedSerial).toBe(false)
    expect(result.copiedCondition).toBe(false)
    expect(updateProductDoc).toHaveBeenCalledWith(
      "want-a5",
      expect.objectContaining({
        catalogueImageProductId: "have-a5",
      })
    )
    const payload = vi.mocked(updateProductDoc).mock.calls[0][1] as Record<string, unknown>
    expect(payload.serialNumber).toBeUndefined()
    expect(payload.condition).toBeUndefined()
  })
})
