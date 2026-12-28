import { describe, expect, it } from "vitest"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"
import type { ReceiptItem } from "@/lib/types/receipt"

function line(partial: Partial<ReceiptItem> & Pick<ReceiptItem, "id" | "discountedPrice">): ReceiptItem {
  return {
    productId: partial.productId || `g:${partial.id}`,
    quantity: partial.quantity ?? 1,
    ...partial,
  }
}

describe("reconcileReceipt", () => {
  it("treats extracted lines as resolved when the printed total matches", () => {
    const recon = reconcileReceipt({
      items: [
        line({ id: "1", discountedPrice: 19.69, quantity: 1 }),
        line({ id: "2", discountedPrice: 115.14, quantity: 1 }),
      ],
      totalOriginal: 134.83,
      totalAmount: 15,
    })
    expect(recon.unresolvedCount).toBe(0)
    expect(recon.differenceOriginal).toBe(0)
    expect(recon.processingStatus).toBe("reconciled")
  })

  it("includes a refundable deposit in the printed total without counting it as a product", () => {
    const recon = reconcileReceipt({
      items: [line({ id: "1", discountedPrice: 10, quantity: 1, lineTotal: 10 })],
      totalOriginal: 11.5,
      depositOriginal: 1.5,
      totalAmount: 11.5,
    })
    expect(recon.extractedItemCount).toBe(1)
    expect(recon.lineTotalOriginal).toBe(11.5)
    expect(recon.differenceOriginal).toBe(0)
    expect(recon.processingStatus).toBe("reconciled")
  })

  it("flags needs_review when a line is marked needs_review", () => {
    const recon = reconcileReceipt({
      items: [line({ id: "1", discountedPrice: 10, reconciliationStatus: "needs_review" })],
      totalOriginal: 10,
      totalAmount: 10,
    })
    expect(recon.unresolvedCount).toBe(1)
    expect(recon.processingStatus).toBe("needs_review")
  })
})
