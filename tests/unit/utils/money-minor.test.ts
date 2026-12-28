import { describe, expect, it } from "vitest"
import { fromMinorUnits, toMinorUnits } from "@/lib/utils/money-minor"
import { groceryReceiptFingerprint } from "@/lib/utils/grocery-product-key"

describe("integer minor units", () => {
  it("stores DKK amounts as integer øre", () => {
    expect(toMinorUnits(301.03)).toBe(30103)
    expect(toMinorUnits(24.95)).toBe(2495)
    expect(toMinorUnits(1.5)).toBe(150)
    expect(toMinorUnits(60.21)).toBe(6021)
    expect(fromMinorUnits(30103)).toBe(301.03)
  })

  it("builds a stable grocery import fingerprint", () => {
    expect(
      groceryReceiptFingerprint({
        storeName: "Føtex Valby",
        receiptNumber: "2105-83-770-2",
      })
    ).toBe("føtex valby|2105-83-770-2")
  })
})
