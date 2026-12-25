import { describe, expect, it } from "vitest"
import {
  groceryItemDisplayName,
  translateGroceryItemName,
} from "@/lib/utils/grocery-translate"
import { buildStoreInsights } from "@/lib/utils/store-visits"
import type { Receipt } from "@/lib/types/receipt"
import type { Store } from "@/lib/types/store"

describe("grocery translate", () => {
  it("translates Danish till names and keeps a stored English name", () => {
    expect(translateGroceryItemName("Øko Arla letmælk 1 L")).toBe(
      "Organic Arla semi-skimmed milk 1 L"
    )
    expect(translateGroceryItemName("Kiwi", "Kiwi fruit")).toBe("Kiwi fruit")
    expect(groceryItemDisplayName("Øko squash").english).toBe("Organic courgette")
  })
})

describe("store visits", () => {
  it("counts shopping visits against the central store name", () => {
    const stores: Store[] = [{ userId: "u1", id: "s1", name: "Føtex Valby" }]
    const receipts: Receipt[] = [
      {
        id: "r1",
        receiptNumber: "1",
        storeName: "Føtex Valby",
        storeId: "s1",
        receiptDate: "2026-12-23T11:31:00.000Z",
        userId: "u1",
        kind: "grocery",
        totalAmount: 119.08,
        totalOriginal: 1063.96,
        originalCurrency: "DKK",
        items: [],
      },
    ]
    const insights = buildStoreInsights(stores, receipts)
    expect(insights[0]?.visitCount).toBe(1)
    expect(insights[0]?.totalHome).toBe(119.08)
  })
})
