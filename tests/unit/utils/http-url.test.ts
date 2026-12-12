import { describe, expect, it } from "vitest"
import {
  isAbsoluteUrl,
  isCatalogOrHttpAsset,
  isPublicAssetPath,
  isReceiptOrHttpAsset,
} from "@/lib/utils/http-url"

describe("http-url helpers", () => {
  it("accepts absolute http(s) URLs", () => {
    expect(isAbsoluteUrl("https://example.com/a.jpg")).toBe(true)
    expect(isAbsoluteUrl("http://example.com")).toBe(true)
    expect(isAbsoluteUrl("/relative/path")).toBe(false)
    expect(isAbsoluteUrl("not a url")).toBe(false)
  })

  it("guards public asset paths against traversal", () => {
    expect(isPublicAssetPath("/catalog/phone.png", "catalog")).toBe(true)
    expect(isPublicAssetPath("/catalog/../secret", "catalog")).toBe(false)
    expect(isPublicAssetPath("/receipts/a.pdf", "receipts")).toBe(true)
  })

  it("combines catalog/receipts with absolute URLs", () => {
    expect(isCatalogOrHttpAsset("https://cdn.example.com/x.png")).toBe(true)
    expect(isCatalogOrHttpAsset("/catalog/x.png")).toBe(true)
    expect(isReceiptOrHttpAsset("/receipts/inv.pdf")).toBe(true)
    expect(isReceiptOrHttpAsset("/catalog/x.png")).toBe(false)
  })
})
