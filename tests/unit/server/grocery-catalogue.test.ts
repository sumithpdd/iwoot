import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

vi.mock("@/lib/server/repositories/grocery-products.repository", () => ({
  createGroceryProductDoc: vi.fn(),
  findGroceryProductByKey: vi.fn(),
  getGroceryProductById: vi.fn(),
  listGroceryProductsByUser: vi.fn(),
  updateGroceryProductDoc: vi.fn(),
}))

vi.mock("@/lib/server/storage-admin", () => ({
  uploadUserAssetDetailed: vi.fn(),
}))

vi.mock("@/lib/server/resale/product-media", () => ({
  importUserAssetFromUrl: vi.fn(),
}))

vi.mock("@/lib/server/ai/grocery-product-identify", () => ({
  identifyGroceryProduct: vi.fn(),
}))

vi.mock("@/lib/server/repositories/receipts.repository", () => ({
  listReceiptsByUser: vi.fn().mockResolvedValue([]),
  updateReceiptDoc: vi.fn(),
}))

import {
  findGroceryProductByKey,
  getGroceryProductById,
  listGroceryProductsByUser,
  updateGroceryProductDoc,
} from "@/lib/server/repositories/grocery-products.repository"
import { listReceiptsByUser } from "@/lib/server/repositories/receipts.repository"
import { importUserAssetFromUrl } from "@/lib/server/resale/product-media"
import {
  addProductImageReference,
  searchGroceryProducts,
} from "@/lib/server/grocery-catalogue"

describe("grocery catalogue", () => {
  beforeEach(() => {
    vi.mocked(listReceiptsByUser).mockResolvedValue([])
    vi.mocked(listGroceryProductsByUser).mockResolvedValue([
      {
        id: "gp1",
        userId: "u1",
        schemaVersion: 1,
        key: "g:sal-valnødder-250g",
        name: "SAL. VALNØDDER 250G",
        nameEn: "Salling walnuts 250 g",
        localisedNames: { da: "SAL. VALNØDDER 250G", en: "Salling walnuts 250 g" },
        aliases: ["walnuts", "valnødder"],
      },
    ])
  })

  it("searches walnuts and valnødder against the reusable catalogue", async () => {
    const english = await searchGroceryProducts("u1", "walnuts")
    const danish = await searchGroceryProducts("u1", "valnødder")
    expect(english).toHaveLength(1)
    expect(danish[0]?.id).toBe("gp1")
  })

  it("stores a representative image separately from the grocery transaction", async () => {
    vi.mocked(getGroceryProductById).mockResolvedValue({
      id: "gp1",
      userId: "u1",
      schemaVersion: 1,
      key: "g:sal-valnødder-250g",
      name: "SAL. VALNØDDER 250G",
      imageReferences: [],
    })
    vi.mocked(importUserAssetFromUrl).mockResolvedValue({
      ok: true,
      url: "https://storage.example/walnuts.jpg",
      thumbnailUrl: "https://storage.example/walnuts-thumb.jpg",
      mimeType: "image/jpeg",
      checksum: "abc",
      sizeBytes: 10,
      storagePath: "users/u1/products/gp1/images/walnuts.jpg",
      sourceUrl: "https://example.com/walnuts.jpg",
    })

    const result = await addProductImageReference("u1", {
      productId: "gp1",
      imageUrl: "https://example.com/walnuts.jpg",
      matchType: "representative",
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.matchType).toBe("representative")
      expect(result.verificationStatus).toBe("representative")
    }
    expect(updateGroceryProductDoc).toHaveBeenCalled()
    expect(findGroceryProductByKey).not.toHaveBeenCalled()
  })

  it("denies image updates for another user's grocery product", async () => {
    vi.mocked(getGroceryProductById).mockResolvedValue({
      id: "gp2",
      userId: "other",
      schemaVersion: 1,
      key: "g:secret",
      name: "Secret",
    })
    await expect(
      addProductImageReference("u1", {
        productId: "gp2",
        imageUrl: "https://example.com/x.jpg",
      })
    ).resolves.toEqual({ ok: false, error: "Grocery product not found" })
  })
})
