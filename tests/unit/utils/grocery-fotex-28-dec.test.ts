import { describe, expect, it } from "vitest"
import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import { groceryPriceHistory } from "@/lib/utils/grocery-history"
import { grocerySearchNeedles } from "@/lib/utils/grocery-categories"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"
import { toMinorUnits } from "@/lib/utils/money-minor"

function item(
  partial: Partial<ReceiptItem> & Pick<ReceiptItem, "id" | "name" | "discountedPrice">
): ReceiptItem {
  return {
    productId: `g:${partial.id}`,
    quantity: 1,
    originalPrice: partial.originalPrice ?? partial.discountedPrice,
    lineTotal: partial.lineTotal ?? partial.discountedPrice * (partial.quantity ?? 1),
    ...partial,
  }
}

const fotex28: Receipt = {
  id: "r-28",
  receiptNumber: "2105-83-770-2",
  storeName: "Føtex Valby",
  receiptDate: "2026-12-28T12:19:00.000Z",
  receiptTime: "12:19",
  userId: "u1",
  kind: "grocery",
  originalCurrency: "DKK",
  homeCurrency: "GBP",
  totalOriginal: 301.03,
  totalOriginalMinor: 30103,
  totalAmount: 33.7,
  discountOriginal: 24.95,
  vatOriginal: 60.21,
  depositOriginal: 1.5,
  depositOriginalMinor: 150,
  paymentMethod: "Dankort",
  items: [
    item({ id: "1", name: "BLOMKÅL, LØS", discountedPrice: 18, category: "vegetables" }),
    item({
      id: "2",
      name: "FRISK PRESSET 0,5 L",
      discountedPrice: 29,
      category: "drinks",
    }),
    item({ id: "3", name: "HINDBÆR 125 G", discountedPrice: 25, category: "fruit" }),
    item({
      id: "4",
      name: "LIME",
      quantity: 2,
      discountedPrice: 3.5,
      lineTotal: 7,
      category: "fruit",
    }),
    item({ id: "5", name: "MANGO", discountedPrice: 17, category: "fruit" }),
    item({
      id: "6",
      name: "ØKO CLEMENTINER 500G",
      discountedPrice: 15,
      category: "fruit",
    }),
    item({
      id: "7",
      name: "ØKO ARLA SØDMÆLK 1L",
      quantity: 2,
      discountedPrice: 16.54,
      lineTotal: 33.08,
      category: "milk",
      brand: "Arla",
    }),
    item({
      id: "8",
      name: "TOILETBØRSTE",
      discountedPrice: 11.5,
      category: "household",
    }),
    item({
      id: "9",
      name: "GLUTENFRI PASTA",
      discountedPrice: 20,
      category: "pantry",
    }),
    item({
      id: "10",
      name: "SAL. VALNØDDER 250G",
      discountedPrice: 33.95,
      category: "snacks",
    }),
    item({
      id: "11",
      name: "SALINA GROFT SALT",
      discountedPrice: 5,
      category: "pantry",
    }),
    item({
      id: "12",
      name: "LIBERO TOUCH STR 6",
      originalPrice: 109.95,
      discountedPrice: 85,
      lineTotal: 85,
      category: "personal_care",
      brand: "Libero",
    }),
  ],
}

describe("Føtex Valby 28 December 2026 receipt", () => {
  it("records 12 products, deposit, discount, VAT, and a matching total", () => {
    expect(fotex28.items).toHaveLength(12)
    const recon = reconcileReceipt(fotex28)
    expect(recon.extractedItemCount).toBe(12)
    expect(recon.lineTotalOriginal).toBe(301.03)
    expect(recon.printedTotalOriginal).toBe(301.03)
    expect(recon.differenceOriginal).toBe(0)
    expect(recon.processingStatus).toBe("reconciled")
    expect(toMinorUnits(fotex28.discountOriginal!)).toBe(2495)
    expect(toMinorUnits(fotex28.vatOriginal!)).toBe(6021)
    expect(toMinorUnits(fotex28.depositOriginal!)).toBe(150)
  })

  it("finds walnuts and valnødder without treating them as almonds", () => {
    expect(grocerySearchNeedles("walnuts")).toEqual(
      expect.arrayContaining(["walnuts", "valnødder"])
    )
    const english = groceryPriceHistory([fotex28], { query: "walnuts", period: "all" })
    const danish = groceryPriceHistory([fotex28], { query: "valnødder", period: "all" })
    const almonds = groceryPriceHistory([fotex28], { query: "almonds", period: "all" })
    expect(english.points).toHaveLength(1)
    expect(danish.points[0]?.itemName).toContain("VALNØDDER")
    expect(almonds.points).toHaveLength(0)
    expect(translateGroceryItemName("SAL. VALNØDDER 250G")).toMatch(/walnut/i)
  })

  it("does not treat walnuts as cashew nuts", () => {
    const cashewReceipt = {
      ...fotex28,
      items: [
        ...fotex28.items,
        item({
          id: "13",
          name: "Cashewnødder",
          nameEn: "Cashew nuts",
          discountedPrice: 10,
          category: "snacks",
        }),
      ],
    }
    const walnuts = groceryPriceHistory([cashewReceipt], { query: "walnuts", period: "all" })
    expect(walnuts.points.map((point) => point.itemName)).toEqual(["SAL. VALNØDDER 250G"])
  })

  it("leaves juice flavour and pasta brand unconfirmed", () => {
    const juice = fotex28.items.find((row) => row.name?.includes("PRESSET"))
    const pasta = fotex28.items.find((row) => row.name?.includes("PASTA"))
    expect(juice?.nameEn).toBeUndefined()
    expect(pasta?.brand).toBeUndefined()
    expect(pasta?.packSize).toBeUndefined()
  })
})
