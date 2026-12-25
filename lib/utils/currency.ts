export const SUPPORTED_CURRENCIES = [
  "GBP",
  "DKK",
  "EUR",
  "USD",
  "SEK",
  "NOK",
  "CHF",
] as const

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number]

export function isSupportedCurrency(value: string): value is SupportedCurrency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
}

export function normalizeCurrencyCode(value: unknown, fallback = "GBP"): string {
  if (typeof value !== "string") return fallback
  const code = value.trim().toUpperCase()
  return isSupportedCurrency(code) ? code : fallback
}

/** Round to 2 decimal places using half-up (money). */
export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

export function convertAmount(amount: number, fxRateHomePerOriginal: number): number {
  return roundMoney(amount * fxRateHomePerOriginal)
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}
