import { roundMoney } from "@/lib/utils/currency"

/** ISO-4217 currencies used by IWOOT all have 2 minor digits. */
export const MONEY_MINOR_SCALE = 100

export function toMinorUnits(amount: number): number {
  return Math.round((amount + Number.EPSILON) * MONEY_MINOR_SCALE)
}

export function fromMinorUnits(minor: number): number {
  return roundMoney(minor / MONEY_MINOR_SCALE)
}

export function moneyOrMinor(
  decimal: number | undefined,
  minor: number | undefined
): number {
  if (typeof minor === "number" && Number.isFinite(minor)) {
    return fromMinorUnits(minor)
  }
  return roundMoney(decimal ?? 0)
}
