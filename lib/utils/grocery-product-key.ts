/** Stable grocery catalogue key derived from the till name. */
export function groceryProductKey(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9æøå]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
  return `g:${slug || "item"}`
}

export function groceryReceiptFingerprint(input: {
  storeName: string
  receiptNumber?: string
  receiptDate?: string
  totalOriginalMinor?: number
}): string {
  const store = input.storeName.trim().toLowerCase().replace(/\s+/g, " ")
  const number = (input.receiptNumber || "").trim().toLowerCase()
  if (number) return `${store}|${number}`
  const date = (input.receiptDate || "").slice(0, 10)
  const total =
    typeof input.totalOriginalMinor === "number"
      ? String(input.totalOriginalMinor)
      : ""
  return `${store}|${date}|${total}`
}
