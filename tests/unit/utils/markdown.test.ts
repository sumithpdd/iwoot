import { describe, expect, it } from "vitest"
import { markdownPreview, renderSanitizedMarkdown } from "@/lib/utils/markdown"

describe("markdown", () => {
  it("renders headings, lists, tables and links", () => {
    const html = renderSanitizedMarkdown(
      "# Title\n\n- one\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n[Shop](https://example.com)"
    )
    expect(html).toContain("<h1>")
    expect(html).toContain("<li>")
    expect(html).toContain("<table>")
    expect(html).toContain("https://example.com")
  })

  it("strips script tags and javascript urls", () => {
    const html = renderSanitizedMarkdown(
      'Hello <script>alert(1)</script> [x](javascript:alert(1))'
    )
    expect(html.toLowerCase()).not.toContain("<script")
    expect(html.toLowerCase()).not.toContain("javascript:")
  })

  it("builds a short card preview", () => {
    expect(markdownPreview("# Hello **world**", 8)).toBe("Hello w…")
  })
})
