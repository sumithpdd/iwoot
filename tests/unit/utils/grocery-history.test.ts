import { describe, expect, it } from "vitest"
import type { Receipt } from "@/lib/types/receipt"
import {
  groceryCategorySpend,
  groceryPriceHistory,
  parseGroceryPriceQuery,
  summarizeGroceryHistory,
} from "@/lib/utils/grocery-history"
import { convertAmount, formatMoney } from "@/lib/utils/currency"

const shopping: Receipt = {
  id: "r1",
  receiptNumber: "1",
  storeName: "Føtex Valby",
  receiptDate: "2026-12-23T11:31:00.000Z",
  userId: "u1",
  kind: "grocery",
  originalCurrency: "DKK",
  homeCurrency: "GBP",
  fxRate: 0.11192,
  totalOriginal: 80.76,
  totalAmount: 9.04,
  items: [
    {
      id: "1",
      productId: "g:letmaelk",
      name: "Øko Arla letmælk 1L",
      category: "milk",
      quantity: 1,
      originalPrice: 14.6,
      discountedPrice: 14.6,
    },
    {
      id: "2",
      productId: "g:sodmaelk",
      name: "Øko Arla sødmælk 1L",
      category: "milk",
      quantity: 4,
      originalPrice: 16.54,
      discountedPrice: 16.54,
    },
  ],
}

describe("grocery history", () => {
  it("converts DKK milk prices into GBP on the purchase day", () => {
    expect(convertAmount(14.6, 0.11192)).toBe(1.63)
    const history = groceryPriceHistory([shopping], {
      query: "milk",
      period: "all",
      homeCurrency: "GBP",
    })
    expect(history.points).toHaveLength(2)
    const letmaelk = history.points.find((p) => p.itemName.includes("letmælk"))
    expect(letmaelk?.paidHome).toBe(1.63)
  })

  it("filters last week separately from this week", () => {
    const now = new Date("2026-12-23T20:00:00.000Z")
    const thisWeek = groceryPriceHistory([shopping], {
      query: "milk",
      period: "this_week",
      now,
    })
    const lastWeek = groceryPriceHistory([shopping], {
      query: "milk",
      period: "last_week",
      now,
    })
    expect(thisWeek.points.length).toBe(2)
    expect(lastWeek.points.length).toBe(0)
  })

  it("parses natural language grocery questions", () => {
    expect(parseGroceryPriceQuery("What was the price of milk last month?")).toEqual({
      itemQuery: "milk",
      period: "last_month",
    })
  })

  it("summarizes missing history without inventing a price", () => {
    const history = groceryPriceHistory([shopping], {
      query: "bread",
      period: "last_month",
      now: new Date("2026-12-23T20:00:00.000Z"),
    })
    expect(summarizeGroceryHistory(history)).toMatch(/No bread purchases/)
  })

  it("keeps walnut history when Refresh sends category=all", () => {
    const walnuts: Receipt = {
      ...shopping,
      items: [
        {
          id: "w1",
          productId: "g:valnodder",
          name: "SAL. VALNØDDER 250G",
          nameEn: "Salling walnuts 250 g",
          category: "snacks",
          quantity: 1,
          originalPrice: 33.95,
          discountedPrice: 33.95,
        },
      ],
    }
    const history = groceryPriceHistory([walnuts], {
      query: "valnødder",
      category: "all",
      period: "all",
    })
    expect(history.points).toHaveLength(1)
    expect(history.points[0]?.itemName).toContain("VALNØDDER")
  })

  it("rolls milk into category spend", () => {
    const categories = groceryCategorySpend([shopping])
    expect(categories[0]?.key).toBe("milk")
    expect(formatMoney(1.63, "GBP")).toContain("1.63")
  })
})
