import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import { roundMoney } from "@/lib/utils/currency"
import { fromMinorUnits, toMinorUnits } from "@/lib/utils/money-minor"

export type ReceiptProcessingStatus =
  | "saved"
  | "extracted"
  | "partial"
  | "reconciled"
  | "needs_review"

export type ReceiptLineStatus =
  | "extracted"
  | "linked"
  | "created"
  | "discount"
  | "needs_review"
  | "excluded"

export interface ReceiptReconciliation {
  extractedItemCount: number
  linkedOrCreatedCount: number
  unresolvedCount: number
  lineTotalOriginal: number
  printedTotalOriginal: number | null
  differenceOriginal: number | null
  ocrConfidence: number | null
  processingStatus: ReceiptProcessingStatus
}

const NON_PRODUCT = new Set(["discount", "excluded"])

export function linePaidOriginal(item: ReceiptItem): number {
  if (typeof item.lineTotalMinor === "number") {
    return fromMinorUnits(item.lineTotalMinor)
  }
  const qty = item.quantityUnknown ? 1 : item.quantity || 1
  return roundMoney((item.lineTotal ?? item.discountedPrice * qty) || 0)
}

export function reconcileReceipt(
  receipt: Pick<
    Receipt,
    | "items"
    | "totalOriginal"
    | "totalAmount"
    | "discountOriginal"
    | "vatOriginal"
    | "depositOriginal"
    | "depositOriginalMinor"
    | "totalOriginalMinor"
    | "ocrConfidence"
    | "processingStatus"
  >
): ReceiptReconciliation {
  const items = receipt.items || []
  const extractedItemCount = items.filter((item) => {
    const status = item.reconciliationStatus || "extracted"
    return status !== "excluded" && status !== "discount"
  }).length
  const linkedOrCreatedCount = items.filter((item) =>
    ["linked", "created"].includes(item.reconciliationStatus || "")
  ).length
  const unresolvedCount = items.filter(
    (item) => item.reconciliationStatus === "needs_review"
  ).length

  const productLines = items.filter(
    (item) => !NON_PRODUCT.has(item.reconciliationStatus || "")
  )
  const depositMinor =
    typeof receipt.depositOriginalMinor === "number"
      ? receipt.depositOriginalMinor
      : toMinorUnits(receipt.depositOriginal ?? 0)
  const lineMinor =
    productLines.reduce((sum, item) => sum + toMinorUnits(linePaidOriginal(item)), 0) +
    depositMinor
  const lineTotalOriginal = fromMinorUnits(lineMinor)
  const printed =
    typeof receipt.totalOriginalMinor === "number"
      ? fromMinorUnits(receipt.totalOriginalMinor)
      : typeof receipt.totalOriginal === "number"
        ? receipt.totalOriginal
        : typeof receipt.totalAmount === "number"
          ? receipt.totalAmount
          : null
  const differenceOriginal =
    printed == null ? null : fromMinorUnits(lineMinor - toMinorUnits(printed))

  let processingStatus: ReceiptProcessingStatus =
    receipt.processingStatus || (items.length ? "extracted" : "saved")
  if (!items.length) processingStatus = "saved"
  else if (unresolvedCount > 0 || (differenceOriginal != null && Math.abs(differenceOriginal) > 0.05)) {
    processingStatus = "needs_review"
  } else if (printed != null) {
    processingStatus = "reconciled"
  }

  return {
    extractedItemCount,
    linkedOrCreatedCount,
    unresolvedCount,
    lineTotalOriginal,
    printedTotalOriginal: printed,
    differenceOriginal,
    ocrConfidence: receipt.ocrConfidence ?? null,
    processingStatus,
  }
}
