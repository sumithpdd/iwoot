import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  makeAccessoryFixtures,
  makeHaveProduct,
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

import {
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import { upsertHaveProduct } from "@/lib/server/resale/have-products"
import {
  archiveProduct,
  getRelatedProducts,
  linkProducts,
  searchProducts,
  updateProductFields,
} from "@/lib/server/resale/product-inventory"

describe("searchProducts", () => {
  beforeEach(() => vi.clearAllMocks())

  it("filters by order reference and ownership without inventing rows", async () => {
    const { phone, caseItem, glass } = makeAccessoryFixtures("prod_duo")
    vi.mocked(listProductsByUser).mockResolvedValue([phone, caseItem, glass])

    const byOrder = await searchProducts(TEST_UID, {
      query: "203-9640329",
    })
    expect(byOrder.ok).toBe(true)
    if (!byOrder.ok) return
    expect(byOrder.products.map((p) => p.id).sort()).toEqual([
      "prod_case",
      "prod_glass",
    ])

    const owned = await searchProducts(TEST_UID, { ownershipStatus: "owned" })
    expect(owned.ok).toBe(true)
    if (!owned.ok) return
    expect(owned.products.map((p) => p.id)).toEqual(["prod_duo"])
  })

  it("hides archived products by default", async () => {
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeHaveProduct({ id: "live", name: "Live" }),
      makeHaveProduct({ id: "gone", name: "Gone", archived: true }),
    ])
    const res = await searchProducts(TEST_UID, { query: "gone" })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.products).toHaveLength(0)

    const withArchived = await searchProducts(TEST_UID, {
      query: "gone",
      includeArchived: true,
    })
    expect(withArchived.ok).toBe(true)
    if (!withArchived.ok) return
    expect(withArchived.products.map((p) => p.id)).toEqual(["gone"])
  })
})

describe("updateProductFields", () => {
  beforeEach(() => vi.clearAllMocks())

  it("partial-updates have via upsert + ownership extras", async () => {
    vi.mocked(getProductById).mockResolvedValue(
      makeHaveProduct({ id: "p1", ownershipStatus: "ordered" })
    )
    vi.mocked(upsertHaveProduct).mockResolvedValue({
      ok: true,
      productId: "p1",
      created: false,
    })
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)

    const res = await updateProductFields(TEST_UID, {
      productId: "p1",
      color: "Night Sky",
      ownershipStatus: "owned",
      orderReference: "150333578",
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.changedFields).toEqual(
      expect.arrayContaining(["color", "ownershipStatus", "orderReference"])
    )
    expect(upsertHaveProduct).toHaveBeenCalled()
    expect(updateProductDoc).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({
        ownershipStatus: "owned",
        orderReference: "150333578",
      })
    )
  })

  it("rejects other users", async () => {
    vi.mocked(getProductById).mockResolvedValue(
      makeHaveProduct({ id: "p1", userId: "someone_else" })
    )
    const res = await updateProductFields(TEST_UID, {
      productId: "p1",
      notes: "x",
    })
    expect(res).toEqual({ ok: false, error: "Product not found" })
  })
})

describe("linkProducts / getRelatedProducts", () => {
  beforeEach(() => vi.clearAllMocks())

  it("links accessory and returns related", async () => {
    const { phone, caseItem } = makeAccessoryFixtures("phone")
    vi.mocked(getProductById).mockImplementation(async (id) => {
      if (id === "phone") return phone
      if (id === "prod_case") return caseItem
      return null
    })
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)

    const linked = await linkProducts(TEST_UID, {
      fromProductId: "prod_case",
      toProductId: "phone",
      relation: "accessory_for",
      bidirectional: true,
    })
    expect(linked.ok).toBe(true)
    expect(updateProductDoc).toHaveBeenCalledTimes(2)

    vi.mocked(getProductById).mockImplementation(async (id) => {
      if (id === "prod_case") {
        return {
          ...caseItem,
          relatedProducts: [
            { productId: "phone", relation: "accessory_for" as const },
          ],
        }
      }
      if (id === "phone") return phone
      return null
    })

    const related = await getRelatedProducts(TEST_UID, {
      productId: "prod_case",
    })
    expect(related.ok).toBe(true)
    if (!related.ok) return
    expect(related.related[0]?.product.id).toBe("phone")
  })
})

describe("archiveProduct", () => {
  beforeEach(() => vi.clearAllMocks())

  it("sets archived + ownershipStatus", async () => {
    vi.mocked(getProductById).mockResolvedValue(makeHaveProduct({ id: "p1" }))
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)
    const res = await archiveProduct(TEST_UID, { productId: "p1" })
    expect(res).toEqual({ ok: true, productId: "p1", archived: true })
    expect(updateProductDoc).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({
        archived: true,
        ownershipStatus: "archived",
      })
    )
  })
})
