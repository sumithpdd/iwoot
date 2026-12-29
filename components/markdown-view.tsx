"use client"

import { renderSanitizedMarkdown } from "@/lib/utils/markdown"

export function MarkdownView({
  markdown,
  className,
}: {
  markdown: string
  className?: string
}) {
  const html = renderSanitizedMarkdown(markdown)
  if (!html) return null
  return (
    <div
      className={
        className ||
        "prose prose-sm dark:prose-invert max-w-none text-base leading-relaxed [&_a]:text-blue-600 [&_a]:underline [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1"
      }
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}
