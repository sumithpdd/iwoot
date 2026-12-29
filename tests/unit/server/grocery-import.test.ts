import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

vi.mock("@/lib/server/groceries", () => ({
  prepareReceiptForSave: vi.fn(),
}))

vi.mock("@/lib/server/repositories/receipts.repository", () => ({
  createReceiptDoc: vi.fn(),
  createReceiptDocWithId: vi.fn(),
  findShoppingReceiptDuplicate: vi.fn(),
  getReceiptById: vi.fn(),
  listReceiptsByUser: vi.fn(),
  updateReceiptDoc: vi.fn(),
}))

vi.mock("@/lib/server/grocery-catalogue", () => ({
  addProductImageReference: vi.fn(),
  identifyAndStoreGroceryProduct: vi.fn(),
  searchGroceryProducts: vi.fn(),
  setProductThumbnail: vi.fn(),
  syncGroceryCatalogueFromReceipt: vi.fn(),
  upsertGroceryProduct: vi.fn(),
  enrichReceiptsWithCatalogueThumbs: vi.fn(async (_uid: string, receipts: unknown) => receipts),
  fillMissingGroceryImages: vi.fn(),
}))

vi.mock("@/lib/server/storage-admin", () => ({
  uploadUserAssetDetailed: vi.fn(),
}))

vi.mock("@/lib/server/ai/grocery-receipt-parse", () => ({
  loadReceiptImageBytes: vi.fn(),
  parseGroceryReceiptImage: vi.fn(),
}))

vi.mock("@/lib/server/repositories/user-settings.repository", () => ({
  getUserSettings: vi.fn(),
}))

import { prepareReceiptForSave } from "@/lib/server/groceries"
import {
  createReceiptDoc,
  findShoppingReceiptDuplicate,
  getReceiptById,
  updateReceiptDoc,
} from "@/lib/server/repositories/receipts.repository"
import { syncGroceryCatalogueFromReceipt } from "@/lib/server/grocery-catalogue"
import { uploadUserAssetDetailed } from "@/lib/server/storage-admin"
import { loadReceiptImageBytes } from "@/lib/server/ai/grocery-receipt-parse"
import {
  saveGroceryReceipt,
  uploadReceiptAttachment,
} from "@/lib/server/grocery-import"

const draft = {
  receiptNumber: "2105-83-770-2",
  storeName: "Føtex Valby",
  receiptDate: "2026-12-28T12:19:00.000Z",
  userId: "u1",
  kind: "grocery" as const,
  originalCurrency: "DKK",
  totalOriginal: 301.03,
  totalAmount: 0,
  items: [
    {
      id: "1",
      productId: "",
      name: "BLOMKÅL, LØS",
      quantity: 1,
      discountedPrice: 18,
    },
  ],
}

describe("grocery receipt import", () => {
  beforeEach(() => {
    vi.mocked(prepareReceiptForSave).mockResolvedValue({
      ...draft,
      totalAmount: 33.7,
      totalOriginalMinor: 30103,
      importFingerprint: "føtex valby|2105-83-770-2",
      receiptImageStatus: "missing",
    })
    vi.mocked(syncGroceryCatalogueFromReceipt).mockImplementation(
      async (_uid, receipt) => receipt.items
    )
  })

  it("creates a receipt once and leaves the image missing until bytes are stored", async () => {
    vi.mocked(findShoppingReceiptDuplicate).mockResolvedValue(null)
    vi.mocked(createReceiptDoc).mockResolvedValue("new-receipt")
    vi.mocked(getReceiptById).mockResolvedValue({
      ...draft,
      id: "new-receipt",
      totalAmount: 33.7,
      receiptImageStatus: "missing",
    })

    const saved = await saveGroceryReceipt("u1", draft)
    expect(saved.ok).toBe(true)
    if (saved.ok) {
      expect(saved.created).toBe(true)
      expect(saved.receiptImageStatus).toBe("missing")
    }
    expect(uploadUserAssetDetailed).not.toHaveBeenCalled()
  })

  it("returns the existing shop and receipt number without creating a duplicate", async () => {
    vi.mocked(findShoppingReceiptDuplicate).mockResolvedValue({
      ...draft,
      id: "existing",
      totalAmount: 33.7,
      receiptImageStatus: "missing",
    })
    vi.mocked(getReceiptById).mockResolvedValue({
      ...draft,
      id: "existing",
      totalAmount: 33.7,
      receiptImageStatus: "missing",
    })

    const saved = await saveGroceryReceipt("u1", draft)
    expect(saved.ok).toBe(true)
    if (saved.ok) {
      expect(saved.created).toBe(false)
      expect(saved.duplicate).toBe(true)
      expect(saved.receiptId).toBe("existing")
    }
    expect(createReceiptDoc).not.toHaveBeenCalled()
  })

  it("does not mark an attachment uploaded when no image is provided", async () => {
    vi.mocked(getReceiptById).mockResolvedValue({
      ...draft,
      id: "existing",
      totalAmount: 33.7,
    })
    const result = await uploadReceiptAttachment("u1", { receiptId: "existing" })
    expect(result.ok).toBe(false)
    expect(uploadUserAssetDetailed).not.toHaveBeenCalled()
  })

  it("stores the original image and then marks the attachment uploaded", async () => {
    vi.mocked(getReceiptById).mockResolvedValue({
      ...draft,
      id: "existing",
      totalAmount: 33.7,
      userId: "u1",
    })
    vi.mocked(loadReceiptImageBytes).mockResolvedValue({
      buffer: Buffer.from("jpeg"),
      mimeType: "image/jpeg",
    })
    vi.mocked(uploadUserAssetDetailed).mockResolvedValue({
      url: "https://storage.example/receipt.jpg",
      thumbnailUrl: "https://storage.example/receipt-thumb.jpg",
      mimeType: "image/jpeg",
      checksum: "abc",
      sizeBytes: 4,
      storagePath: "users/u1/receipts/existing/receipt.jpg",
    })

    const result = await uploadReceiptAttachment("u1", {
      receiptId: "existing",
      base64: "anBlZw==",
      mimeType: "image/jpeg",
    })
    expect(result.ok).toBe(true)
    expect(updateReceiptDoc).toHaveBeenCalledWith(
      "existing",
      expect.objectContaining({ receiptImageStatus: "uploaded" })
    )
  })

  it("denies attachment upload for another user's receipt", async () => {
    vi.mocked(getReceiptById).mockResolvedValue({
      ...draft,
      id: "secret",
      userId: "other",
      totalAmount: 33.7,
    })
    await expect(
      uploadReceiptAttachment("u1", { receiptId: "secret", base64: "anBlZw==" })
    ).resolves.toEqual({ ok: false, error: "Receipt not found" })
  })
})
