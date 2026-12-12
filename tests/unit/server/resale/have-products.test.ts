import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeHaveProduct, TEST_UID } from "@/tests/fixtures/products"

vi.mock("@/lib/server/repositories/products.repository", () => ({
  getProductById: vi.fn(),
  listProductsByUser: vi.fn(),
  updateProductDoc: vi.fn(),
  createProductDoc: vi.fn(),
}))

vi.mock("@/lib/server/resale/brands", () => ({
  ensureBrandId: vi.fn().mockResolvedValue("brand_apple"),
}))

vi.mock("@/lib/server/resale/product-media", () => ({
  attachProductImages: vi.fn().mockResolvedValue({ ok: true, added: 0 }),
}))

import {
  createProductDoc,
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import { upsertHaveProduct } from "@/lib/server/resale/have-products"

describe("upsertHaveProduct", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("creates an owned product with priceBoughtUnknown (no invented price)", async () => {
    vi.mocked(listProductsByUser).mockResolvedValue([])
    vi.mocked(createProductDoc).mockResolvedValue("prod_new")

    const res = await upsertHaveProduct(TEST_UID, {
      name: "iPhone Duo 1TB",
      brand: "Apple",
      website: "https://www.apple.com",
      priceBoughtUnknown: true,
      color: "Night Sky",
      ownershipStatus: "owned",
      orderReference: "150333578",
      retailer: "iD Mobile / Currys",
      date: "2026-12-09",
      ensureBrand: false,
    })

    expect(res).toMatchObject({
      ok: true,
      created: true,
      productId: "prod_new",
    })
    expect(createProductDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "have",
        priceBought: 0,
        priceBoughtUnknown: true,
        ownershipStatus: "owned",
        orderReference: "150333578",
        retailer: "iD Mobile / Currys",
      })
    )
    const payload = vi.mocked(createProductDoc).mock.calls[0][0] as Record<
      string,
      unknown
    >
    expect(payload).not.toHaveProperty("undefined")
    expect(Object.values(payload).every((v) => v !== undefined)).toBe(true)
  })

  it("rejects create without price when priceBoughtUnknown is false", async () => {
    const res = await upsertHaveProduct(TEST_UID, {
      name: "Case",
      brand: "Spigen",
      website: "https://www.spigen.com",
      ensureBrand: false,
    })
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.error).toMatch(/priceBought/)
  })

  it("detects near-duplicate on create", async () => {
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeHaveProduct({
        id: "existing",
        name: "Ultra Hybrid Pro S MagFit",
        brand: "Spigen",
      }),
    ])

    const res = await upsertHaveProduct(TEST_UID, {
      name: "Ultra Hybrid Pro S MagFit",
      brand: "Spigen",
      website: "https://www.spigen.com",
      priceBought: 34.99,
      ensureBrand: false,
    })
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.error).toMatch(/duplicate/i)
    expect(createProductDoc).not.toHaveBeenCalled()
  })

  it("partial-updates only provided fields", async () => {
    vi.mocked(getProductById).mockResolvedValue(
      makeHaveProduct({
        id: "prod_case",
        name: "Ultra Hybrid",
        brand: "Spigen",
        priceBought: 34.99,
        priceBoughtUnknown: false,
        color: "Clear White",
      })
    )
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)

    const res = await upsertHaveProduct(TEST_UID, {
      productId: "prod_case",
      ownershipStatus: "ordered",
      orderReference: "203-9640329-4709911",
    })

    expect(res).toMatchObject({ ok: true, created: false, productId: "prod_case" })
    expect(updateProductDoc).toHaveBeenCalledWith(
      "prod_case",
      expect.objectContaining({
        ownershipStatus: "ordered",
        orderReference: "203-9640329-4709911",
      })
    )
    const patch = vi.mocked(updateProductDoc).mock.calls[0][1]
    expect(patch).not.toHaveProperty("name")
    expect(patch).not.toHaveProperty("color")
    expect(patch).not.toHaveProperty("priceBought")
  })

  it("rejects update for another user", async () => {
    vi.mocked(getProductById).mockResolvedValue(
      makeHaveProduct({ id: "prod_x", userId: "other" })
    )
    const res = await upsertHaveProduct(TEST_UID, {
      productId: "prod_x",
      notes: "nope",
    })
    expect(res).toEqual({ ok: false, error: "Have product not found" })
    expect(updateProductDoc).not.toHaveBeenCalled()
  })
})
