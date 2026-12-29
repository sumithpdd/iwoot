import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

vi.mock("@/lib/server/fx/frankfurter", () => ({
  fetchFxRate: vi.fn(),
}))

vi.mock("@/lib/server/repositories/user-settings.repository", () => ({
  getUserSettings: vi.fn(),
  upsertUserSettings: vi.fn(),
}))

vi.mock("@/lib/server/repositories/receipts.repository", () => ({
  listReceiptsByUser: vi.fn(),
}))

vi.mock("@/lib/server/repositories/stores.repository", () => ({
  findStoreByNameForUser: vi.fn(),
  createStoreDoc: vi.fn(),
  listStoresByUser: vi.fn(),
}))

vi.mock("@/lib/server/grocery-catalogue", () => ({
  enrichReceiptsWithCatalogueThumbs: vi.fn(async (_uid: string, receipts: unknown) => receipts),
}))

import { fetchFxRate } from "@/lib/server/fx/frankfurter"
import { getUserSettings } from "@/lib/server/repositories/user-settings.repository"
import { findStoreByNameForUser } from "@/lib/server/repositories/stores.repository"
import { prepareReceiptForSave } from "@/lib/server/groceries"

describe("prepareReceiptForSave", () => {
  beforeEach(() => {
    vi.mocked(getUserSettings).mockResolvedValue({
      userId: "u1",
      homeCurrency: "GBP",
      schemaVersion: 1,
    })
    vi.mocked(fetchFxRate).mockResolvedValue({
      from: "DKK",
      to: "GBP",
      date: "2026-12-23",
      rate: 0.11192,
      source: "frankfurter",
    })
    vi.mocked(findStoreByNameForUser).mockResolvedValue({
      id: "s1",
      userId: "u1",
      name: "Føtex Valby",
    })
  })

  it("stores original DKK prices, discount, FX, and GBP totals", async () => {
    const prepared = await prepareReceiptForSave("u1", {
      receiptNumber: "51",
      storeName: "Føtex Valby",
      receiptDate: "2026-12-23",
      userId: "u1",
      kind: "grocery",
      originalCurrency: "DKK",
      totalOriginal: 30,
      totalAmount: 0,
      items: [
        {
          id: "1",
          productId: "",
          name: "Frilandsæg 8 M/L",
          category: "eggs",
          quantity: 1,
          originalPrice: 33.95,
          discountedPrice: 30,
        },
      ],
    })

    expect(prepared.homeCurrency).toBe("GBP")
    expect(prepared.fxRate).toBe(0.11192)
    expect(prepared.totalAmount).toBe(3.36)
    expect(prepared.items[0]?.discountAmount).toBe(3.95)
    expect(prepared.items[0]?.paidHome).toBe(3.36)
    expect(prepared.items[0]?.productId).toMatch(/^g:/)
    expect(prepared.items[0]?.nameEn).toBe("Free-range eggs 8 M/L")
    expect(prepared.storeId).toBe("s1")
    expect(prepared.totalOriginalMinor).toBe(3000)
    expect(prepared.items[0]?.lineTotalMinor).toBe(3000)
  })

  it("keeps pant as a deposit rather than a grocery line total", async () => {
    const prepared = await prepareReceiptForSave("u1", {
      receiptNumber: "2105-83-770-2",
      storeName: "Føtex Valby",
      receiptDate: "2026-12-28",
      userId: "u1",
      kind: "grocery",
      originalCurrency: "DKK",
      totalOriginal: 19.5,
      depositOriginal: 1.5,
      vatOriginal: 3.9,
      totalAmount: 0,
      items: [
        {
          id: "1",
          productId: "",
          name: "BLOMKÅL, LØS",
          category: "vegetables",
          quantity: 1,
          originalPrice: 18,
          discountedPrice: 18,
        },
      ],
    })
    expect(prepared.items).toHaveLength(1)
    expect(prepared.depositOriginalMinor).toBe(150)
    expect(prepared.vatOriginalMinor).toBe(390)
    expect(prepared.reconciliation?.differenceOriginal).toBe(0)
    expect(prepared.receiptImageStatus).toBe("missing")
  })
})
