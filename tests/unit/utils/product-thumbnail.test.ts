import { describe, expect, it } from "vitest"
import { pickPrimaryProductImage } from "@/lib/utils/product-thumbnail"
import { summarizePurchaseGroups, totalHaveSpend } from "@/lib/utils/purchase-bundle"
import { makeHaveProduct } from "@/tests/fixtures/products"
import { detectFileKind } from "@/lib/utils/file-magic"
import { assertSafeRemoteUrl } from "@/lib/utils/ssrf"

describe("product thumbnail", () => {
  it("prefers a product photo over a receipt even if the receipt is first", () => {
    const primary = pickPrimaryProductImage([
      {
        url: "https://example.com/receipt.jpg",
        mediaCategory: "receipt",
        isPrimary: true,
      },
      {
        url: "https://example.com/printer.jpg",
        mediaCategory: "product_photo",
      },
    ])
    expect(primary?.url).toBe("https://example.com/printer.jpg")
  })
})

describe("purchase bundles", () => {
  it("does not double-count a shared invoice total", () => {
    const products = [
      makeHaveProduct({
        id: "sub",
        name: "Sub 4",
        brand: "Sonos",
        priceBought: 799,
        purchaseGroupId: "sonos-bundle-1",
        purchaseGroupTotal: 1897,
        allocatedCost: 699,
      }),
      makeHaveProduct({
        id: "era-a",
        name: "Era 300",
        brand: "Sonos",
        priceBought: 449,
        purchaseGroupId: "sonos-bundle-1",
        purchaseGroupTotal: 1897,
        allocatedCost: 599,
      }),
      makeHaveProduct({
        id: "era-b",
        name: "Era 300",
        brand: "Sonos",
        priceBought: 449,
        purchaseGroupId: "sonos-bundle-1",
        purchaseGroupTotal: 1897,
        allocatedCost: 599,
      }),
    ]
    expect(totalHaveSpend(products)).toBe(1897)
    expect(summarizePurchaseGroups(products)[0]?.productIds).toHaveLength(3)
  })
})

describe("upload security helpers", () => {
  it("rejects private image hosts", () => {
    expect(() => assertSafeRemoteUrl("http://127.0.0.1/secret.jpg")).toThrow()
  })

  it("detects jpeg magic bytes", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    expect(detectFileKind(jpeg)).toBe("jpeg")
  })
})
