export function validateTagInput(input: {
  displayName?: unknown
  colour?: unknown
}): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  if (typeof input.displayName !== "string" || !input.displayName.trim()) {
    errors.push("displayName is required")
  }
  if (input.colour !== undefined && typeof input.colour !== "string") {
    errors.push("colour must be a string")
  }
  return { valid: errors.length === 0, errors }
}
