import { describe, expect, it } from "vitest"
import { validateReceipt } from "@/lib/validators/receipt.validator"

describe("validateReceipt", () => {
  it("still requires productId on inventory receipts", () => {
    const result = validateReceipt({
      receiptNumber: "A1",
      storeName: "Currys",
      receiptDate: "2026-12-01",
      userId: "u1",
      totalAmount: 10,
      items: [{ id: "1", productId: "", quantity: 1, discountedPrice: 10 }],
    })
    expect(result.valid).toBe(false)
    expect(result.errors.join(" ")).toMatch(/Product ID/)
  })

  it("accepts grocery lines by name and category", () => {
    const result = validateReceipt({
      receiptNumber: "51-773-5",
      storeName: "Føtex Valby",
      receiptDate: "2026-12-23",
      userId: "u1",
      totalAmount: 1.63,
      kind: "grocery",
      originalCurrency: "DKK",
      homeCurrency: "GBP",
      fxRate: 0.11192,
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
      ],
    })
    expect(result.valid).toBe(true)
  })
})
