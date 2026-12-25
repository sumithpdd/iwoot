import { isSupportedCurrency } from "@/lib/utils/currency"
import type { ValidationResult } from "@/lib/validators/result"

export function validateUserSettingsUpdate(input: {
  homeCurrency?: unknown
}): ValidationResult {
  const errors: string[] = []
  if (input.homeCurrency !== undefined) {
    if (typeof input.homeCurrency !== "string" || !isSupportedCurrency(input.homeCurrency.trim().toUpperCase())) {
      errors.push("Home currency must be a supported ISO code such as GBP")
    }
  }
  return { valid: errors.length === 0, errors }
}
