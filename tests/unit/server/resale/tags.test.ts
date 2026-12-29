import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeWantProduct, OTHER_UID, TEST_UID } from "@/tests/fixtures/products"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/server/repositories/tags.repository", () => ({
  listTagsByUser: vi.fn(),
  getTagById: vi.fn(),
  createTagDoc: vi.fn(),
  updateTagDoc: vi.fn(),
  deleteTagDoc: vi.fn(),
}))
vi.mock("@/lib/server/repositories/products.repository", () => ({
  getProductById: vi.fn(),
  listProductsByUser: vi.fn(),
  updateProductDoc: vi.fn(),
}))
vi.mock("@/lib/server/repositories/want-baskets.repository", () => ({
  getWantBasketById: vi.fn(),
  listWantBasketsByUser: vi.fn(),
  updateWantBasketDoc: vi.fn(),
}))
vi.mock("@/lib/server/repositories/receipts.repository", () => ({
  getReceiptById: vi.fn(),
  listReceiptsByUser: vi.fn(),
  updateReceiptDoc: vi.fn(),
}))
vi.mock("@/lib/server/repositories/notes.repository", () => ({
  getNoteById: vi.fn(),
  updateNoteDoc: vi.fn(),
}))

import {
  createTagDoc,
  getTagById,
  listTagsByUser,
} from "@/lib/server/repositories/tags.repository"
import {
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import { assignTag, createTag, searchByTag } from "@/lib/server/resale/tags"

const tag = {
  id: "t1",
  ownerId: TEST_UID,
  schemaVersion: 1,
  displayName: "HomeEntertainment 2027 upgrade",
  slug: "homeentertainment-2027-upgrade",
  colour: "#4f46e5",
}

describe("tags", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listTagsByUser).mockResolvedValue([])
    vi.mocked(createTagDoc).mockResolvedValue("t1")
    vi.mocked(getTagById).mockResolvedValue(tag)
  })

  it("reuses an existing slug instead of duplicating the project tag", async () => {
    vi.mocked(listTagsByUser).mockResolvedValue([tag])
    const result = await createTag(TEST_UID, {
      displayName: "HomeEntertainment 2027 upgrade",
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.existed).toBe(true)
    expect(createTagDoc).not.toHaveBeenCalled()
  })

  it("does not assign another user's tag", async () => {
    vi.mocked(getTagById).mockResolvedValue({ ...tag, ownerId: OTHER_UID })
    await expect(
      assignTag(TEST_UID, {
        tagId: "t1",
        targetType: "product",
        targetId: "p1",
      })
    ).resolves.toEqual({ ok: false, error: "Tag not found" })
  })

  it("filters products by tag", async () => {
    vi.mocked(listTagsByUser).mockResolvedValue([tag])
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeWantProduct({
        id: "sony",
        name: "BRAVIA 9 II",
        brand: "Sony",
        tagIds: ["t1"],
      }),
      makeWantProduct({ id: "other", name: "Watch", brand: "Apple", tagIds: [] }),
    ])
    const { listWantBasketsByUser } = await import(
      "@/lib/server/repositories/want-baskets.repository"
    )
    const { listReceiptsByUser } = await import(
      "@/lib/server/repositories/receipts.repository"
    )
    vi.mocked(listWantBasketsByUser).mockResolvedValue([])
    vi.mocked(listReceiptsByUser).mockResolvedValue([])
    const result = await searchByTag(TEST_UID, { slug: "homeentertainment-2027-upgrade" })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.products).toHaveLength(1)
    expect(result.products[0].id).toBe("sony")
  })

  it("assigns a tag to an owned product", async () => {
    vi.mocked(getProductById).mockResolvedValue(
      makeWantProduct({ id: "p1", tagIds: [] })
    )
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)
    const result = await assignTag(TEST_UID, {
      tagId: "t1",
      targetType: "product",
      targetId: "p1",
    })
    expect(result.ok).toBe(true)
    expect(updateProductDoc).toHaveBeenCalledWith("p1", { tagIds: ["t1"] })
  })
})
