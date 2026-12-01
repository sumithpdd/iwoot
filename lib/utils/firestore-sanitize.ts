/**
 * Firestore rejects `undefined` anywhere in a document/update payload.
 * Strip undefined recursively; keep `null` (callers map null → FieldValue.delete where needed).
 */

export type Jsonish =
  | null
  | boolean
  | number
  | string
  | Jsonish[]
  | { [key: string]: Jsonish }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  )
}

/**
 * Deep-clone plain data and omit every `undefined` key / array slot.
 * Non-plain objects (Date, FieldValue, Buffer) are passed through unchanged.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === undefined) {
    return value
  }
  if (value === null || typeof value !== "object") {
    return value
  }
  if (Array.isArray(value)) {
    const next = value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item))
    return next as T
  }
  if (!isPlainObject(value)) {
    return value
  }
  const out: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(value)) {
    if (child === undefined) continue
    out[key] = stripUndefinedDeep(child)
  }
  return out as T
}

/** True if the object still contains undefined after a shallow check of own keys. */
export function hasUndefinedOwnKeys(value: Record<string, unknown>): boolean {
  return Object.values(value).some((v) => v === undefined)
}

/**
 * Build a partial update: include only keys present on `patch` (even if null).
 * Omits undefined. Does not invent defaults for missing keys.
 */
export function pickDefined<T extends Record<string, unknown>>(
  patch: T
): Partial<T> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    out[key] = value
  }
  return out as Partial<T>
}
