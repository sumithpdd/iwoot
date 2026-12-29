export function markdownPreview(markdown: string, max = 160): string {
  const plain = (markdown || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (plain.length <= max) return plain
  return `${plain.slice(0, max - 1)}…`
}
