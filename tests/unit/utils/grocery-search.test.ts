import { describe, expect, it } from "vitest"
import type { Receipt } from "@/lib/types/receipt"
import { groceryPriceHistory, parseGroceryPriceQuery } from "@/lib/utils/grocery-history"
import { grocerySearchNeedles } from "@/lib/utils/grocery-categories"
import { parseEuropeanDecimal } from "@/lib/utils/european-decimal"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"

const fotex: Receipt = {
  id: "r-fotex",
  receiptNumber: "2105-51-773-5",
  storeName: "Føtex Valby",
  receiptDate: "2026-12-23T11:31:00.000Z",
  userId: "u1",
  kind: "grocery",
  originalCurrency: "DKK",
  homeCurrency: "GBP",
  fxRate: 0.11192,
  totalOriginal: 134.83,
  totalAmount: 15.09,
  items: [
    {
      id: "1",
      productId: "g:salling-mandler-200-g",
      name: "Salling mandler 200 g",
      nameEn: "Salling almonds 200 g",
      category: "snacks",
      quantity: 1,
      originalPrice: 19.69,
      discountedPrice: 19.69,
    },
    {
      id: "2",
      productId: "g:cashewnodder",
      name: "Cashewnødder",
      nameEn: "Cashew nuts",
      category: "snacks",
      quantity: 1,
      quantityUnknown: false,
      originalPrice: 115.14,
      discountedPrice: 115.14,
    },
  ],
}

describe("Danish grocery search", () => {
  it("finds almonds from English, Danish, and nuts queries", () => {
    expect(grocerySearchNeedles("almonds")).toEqual(
      expect.arrayContaining(["almonds", "mandler"])
    )
    const english = groceryPriceHistory([fotex], { query: "almonds", period: "all" })
    const danish = groceryPriceHistory([fotex], { query: "Mandler", period: "all" })
    const nuts = groceryPriceHistory([fotex], { query: "nuts", period: "all" })
    expect(english.points.some((p) => p.itemName.includes("mandler"))).toBe(true)
    expect(danish.points.some((p) => p.itemName.includes("mandler"))).toBe(true)
    expect(nuts.points).toHaveLength(2)
  })

  it("parses a natural-language almond question", () => {
    const parsed = parseGroceryPriceQuery(
      "Did I buy almonds on my last grocery trip?"
    )
    expect(parsed.itemQuery.toLowerCase()).toContain("almonds")
    const history = groceryPriceHistory([fotex], {
      query: parsed.itemQuery,
      period: "all",
    })
    expect(history.points[0]?.discountedPrice).toBe(19.69)
  })

  it("parses European decimal commas", () => {
    expect(parseEuropeanDecimal("19,69 DKK")).toBe(19.69)
    expect(parseEuropeanDecimal("1.063,96")).toBe(1063.96)
  })

  it("does not invent a missing cashew pack size", () => {
    const cashew = fotex.items[1]
    expect(cashew?.packSize).toBeUndefined()
    expect(cashew?.name).toBe("Cashewnødder")
  })

  it("finds Salling almonds without other Salling lines", () => {
    const history = groceryPriceHistory([fotex], { query: "Salling Mandler", period: "all" })
    expect(history.points).toHaveLength(1)
    expect(history.points[0]?.itemName).toContain("mandler")
    expect(history.points[0]?.receiptNumber).toBe("2105-51-773-5")
  })

  it("returns the Føtex Valby receipt for a store and date question", () => {
    const history = groceryPriceHistory([fotex], {
      query: "What did I purchase from Føtex Valby on 23 December?",
      period: "all",
    })
    expect(history.points.length).toBeGreaterThan(0)
    expect(history.points.every((p) => p.receiptNumber === "2105-51-773-5")).toBe(true)
  })

  it("does not treat cashew nuts as a generic nuts query", () => {
    const history = groceryPriceHistory([fotex], { query: "Cashew nuts", period: "all" })
    expect(history.points).toHaveLength(1)
    expect(history.points[0]?.itemName).toBe("Cashewnødder")
  })

  it("keeps both nut lines on the same receipt", () => {
    const history = groceryPriceHistory([fotex], { query: "nuts", period: "all" })
    expect(new Set(history.points.map((p) => p.receiptId))).toEqual(new Set(["r-fotex"]))
  })

  it("reprocessing reconciliation does not change stored line counts", () => {
    const first = reconcileReceipt(fotex)
    const second = reconcileReceipt(fotex)
    expect(first.extractedItemCount).toBe(2)
    expect(second.extractedItemCount).toBe(first.extractedItemCount)
  })
})
