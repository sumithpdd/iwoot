export function unifiedNoteDiff(before: string, after: string): string[] {
  const left = before.split("\n")
  const right = after.split("\n")
  const lines: string[] = []
  const max = Math.max(left.length, right.length)
  for (let i = 0; i < max; i++) {
    const a = left[i]
    const b = right[i]
    if (a === b) {
      if (a !== undefined) lines.push(`  ${a}`)
      continue
    }
    if (a !== undefined) lines.push(`- ${a}`)
    if (b !== undefined) lines.push(`+ ${b}`)
  }
  return lines
}
