import { marked } from "marked"
import DOMPurify from "isomorphic-dompurify"

export { markdownPreview } from "@/lib/utils/markdown-preview"

marked.setOptions({ gfm: true, breaks: true })

export function renderSanitizedMarkdown(markdown: string): string {
  const raw = markdown?.trim() ?? ""
  if (!raw) return ""
  const html = marked.parse(raw, { async: false }) as string
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ALLOWED_TAGS: [
      "p",
      "br",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "del",
      "h1",
      "h2",
      "h3",
      "h4",
      "ul",
      "ol",
      "li",
      "a",
      "blockquote",
      "code",
      "pre",
      "span",
      "div",
      "hr",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "class"],
  })
}
