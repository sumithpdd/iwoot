/**
 * Parse European and Anglo decimal amounts without mixing thousands separators.
 * Examples: "19,69" → 19.69; "1.063,96" → 1063.96; "19.69" → 19.69; "1,063.96" → 1063.96
 */
export function parseEuropeanDecimal(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null
  }
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const cleaned = trimmed
    .replace(/[^\d,.\-]/g, "")
    .replace(/\s/g, "")
  if (!cleaned || cleaned === "-" || cleaned === "," || cleaned === ".") {
    return null
  }

  const lastComma = cleaned.lastIndexOf(",")
  const lastDot = cleaned.lastIndexOf(".")

  let normalized = cleaned
  if (lastComma >= 0 && lastDot >= 0) {
    if (lastComma > lastDot) {
      // 1.063,96
      normalized = cleaned.replace(/\./g, "").replace(",", ".")
    } else {
      // 1,063.96
      normalized = cleaned.replace(/,/g, "")
    }
  } else if (lastComma >= 0) {
    const parts = cleaned.split(",")
    if (parts.length === 2 && parts[1].length > 0 && parts[1].length <= 3) {
      normalized = `${parts[0].replace(/\./g, "")}.${parts[1]}`
    } else {
      normalized = cleaned.replace(/,/g, "")
    }
  }

  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}
