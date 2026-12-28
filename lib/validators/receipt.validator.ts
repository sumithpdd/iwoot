/**
 * Receipt Validation Utilities
 */

import { Receipt, isShoppingReceipt } from "@/lib/types/receipt"
import { isAbsoluteUrl, isReceiptOrHttpAsset } from "@/lib/utils/http-url"
import { isSupportedCurrency } from "@/lib/utils/currency"
import { isGroceryCategory } from "@/lib/utils/grocery-categories"
import type { ValidationResult } from "@/lib/validators/result"

export type { ValidationResult }

function validateItems(
  items: Receipt["items"],
  shopping: boolean,
  errors: string[]
) {
  items.forEach((item, index) => {
    if (shopping) {
      if (!item.name || item.name.trim().length === 0) {
        errors.push(`Item ${index + 1}: Name is required`)
      }
      if (item.category && !isGroceryCategory(item.category)) {
        errors.push(`Item ${index + 1}: Unknown grocery category`)
      }
    } else if (!item.productId || item.productId.trim().length === 0) {
      errors.push(`Item ${index + 1}: Product ID is required`)
    }
    if (!item.quantityUnknown && (!item.quantity || item.quantity <= 0)) {
      errors.push(`Item ${index + 1}: Quantity must be greater than 0`)
    }
    if (item.discountedPrice < 0) {
      errors.push(`Item ${index + 1}: Price cannot be negative`)
    }
    if (item.originalPrice !== undefined && item.originalPrice < 0) {
      errors.push(`Item ${index + 1}: Original price cannot be negative`)
    }
  })
}

function validateCurrencyFields(
  receipt: Partial<Receipt>,
  errors: string[]
) {
  if (receipt.originalCurrency && !isSupportedCurrency(receipt.originalCurrency)) {
    errors.push("Original currency is not supported")
  }
  if (receipt.homeCurrency && !isSupportedCurrency(receipt.homeCurrency)) {
    errors.push("Home currency is not supported")
  }
  if (receipt.fxRate !== undefined && (!(receipt.fxRate > 0) || !Number.isFinite(receipt.fxRate))) {
    errors.push("FX rate must be a positive number")
  }
  if (receipt.kind && !["inventory", "grocery", "household"].includes(receipt.kind)) {
    errors.push("Receipt kind must be inventory, grocery, or household")
  }
}

export function validateReceipt(
  receipt: Omit<Receipt, "id" | "createdAt" | "updatedAt">
): ValidationResult {
  const errors: string[] = []
  const shopping = isShoppingReceipt(receipt)

  if (!receipt.receiptNumber || receipt.receiptNumber.trim().length === 0) {
    errors.push("Receipt number is required")
  }

  if (!receipt.storeName || receipt.storeName.trim().length === 0) {
    errors.push("Store name is required")
  }

  if (!receipt.receiptDateUnknown) {
    if (!receipt.receiptDate || !isValidDate(receipt.receiptDate)) {
      errors.push("Valid receipt date is required")
    }
  }

  const savedOnly =
    receipt.processingStatus === "saved" &&
    Boolean(receipt.receiptImage || receipt.receiptFile)
  if ((!receipt.items || receipt.items.length === 0) && !savedOnly) {
    errors.push("Receipt must have at least one item")
  }

  if (receipt.items) {
    validateItems(receipt.items, shopping, errors)
  }

  if (receipt.totalAmount < 0) {
    errors.push("Total amount cannot be negative")
  }

  if (receipt.depositOriginal !== undefined && receipt.depositOriginal < 0) {
    errors.push("Deposit cannot be negative")
  }

  if (receipt.vatOriginal !== undefined && receipt.vatOriginal < 0) {
    errors.push("VAT cannot be negative")
  }

  if (!receipt.userId || receipt.userId.trim().length === 0) {
    errors.push("User ID is required")
  }

  if (receipt.receiptImage && !isValidReceiptAsset(receipt.receiptImage)) {
    errors.push("Receipt image must be a valid URL")
  }

  if (receipt.receiptFile && !isValidReceiptAsset(receipt.receiptFile)) {
    errors.push("Receipt file must be a valid URL")
  }

  if (receipt.storeWebsite?.trim() && !isValidUrl(receipt.storeWebsite.trim())) {
    errors.push("Store website must be a valid URL")
  }

  validateCurrencyFields(receipt, errors)

  return {
    valid: errors.length === 0,
    errors,
  }
}

export function validateReceiptUpdate(
  updates: Partial<Omit<Receipt, "id" | "userId" | "createdAt">>
): ValidationResult {
  const errors: string[] = []
  const shopping = isShoppingReceipt(updates)

  if (updates.receiptNumber !== undefined) {
    if (!updates.receiptNumber || updates.receiptNumber.trim().length === 0) {
      errors.push("Receipt number cannot be empty")
    }
  }

  if (updates.storeName !== undefined) {
    if (!updates.storeName || updates.storeName.trim().length === 0) {
      errors.push("Store name cannot be empty")
    }
  }

  if (
    updates.receiptDate !== undefined &&
    updates.receiptDate !== "" &&
    !updates.receiptDateUnknown &&
    !isValidDate(updates.receiptDate)
  ) {
    errors.push("Receipt date must be a valid date")
  }

  if (updates.items !== undefined) {
    if (updates.items.length === 0) {
      errors.push("Receipt must have at least one item")
    }
    validateItems(updates.items, shopping, errors)
  }

  if (updates.totalAmount !== undefined && updates.totalAmount < 0) {
    errors.push("Total amount cannot be negative")
  }

  if (
    updates.receiptImage !== undefined &&
    updates.receiptImage &&
    !isValidReceiptAsset(updates.receiptImage)
  ) {
    errors.push("Receipt image must be a valid URL")
  }

  if (
    updates.receiptFile !== undefined &&
    updates.receiptFile &&
    !isValidReceiptAsset(updates.receiptFile)
  ) {
    errors.push("Receipt file must be a valid URL")
  }

  if (
    updates.storeWebsite !== undefined &&
    updates.storeWebsite &&
    typeof updates.storeWebsite === "string" &&
    updates.storeWebsite.trim() &&
    !isValidUrl(updates.storeWebsite.trim())
  ) {
    errors.push("Store website must be a valid URL")
  }

  if (
    updates.storeId !== undefined &&
    updates.storeId !== null &&
    (typeof updates.storeId !== "string" || !updates.storeId.trim())
  ) {
    errors.push("Invalid store ID")
  }

  validateCurrencyFields(updates, errors)

  return {
    valid: errors.length === 0,
    errors,
  }
}

function isValidUrl(url: string): boolean {
  return isAbsoluteUrl(url)
}

function isValidReceiptAsset(src: string): boolean {
  return isReceiptOrHttpAsset(src)
}

function isValidDate(dateString: string): boolean {
  const date = new Date(dateString)
  return !isNaN(date.getTime())
}
