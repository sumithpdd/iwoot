import { describe, expect, it } from "vitest"
import { matchOwnedProduct } from "@/lib/utils/match-owned-product"
import {
  asProductList,
  makeHaveProduct,
  makeWantProduct,
} from "@/tests/fixtures/products"

describe("matchOwnedProduct", () => {
  const products = asProductList(
    makeHaveProduct({ id: "prod_duo", name: "iPhone Duo 1TB", model: "Duo" }),
    makeHaveProduct({
      id: "prod_case",
      name: "Ultra Hybrid Pro S MagFit",
      brand: "Spigen",
      sku: "ACS123",
    }),
    makeWantProduct({ id: "want_mbp", name: "MacBook Pro 16" })
  )

  it("matches exact document id", () => {
    expect(matchOwnedProduct(products, "prod_duo")?.id).toBe("prod_duo")
  })

  it("fuzzy-matches brand + name tokens", () => {
    expect(matchOwnedProduct(products, "spigen ultra hybrid")?.id).toBe(
      "prod_case"
    )
  })

  it("matches SKU", () => {
    expect(matchOwnedProduct(products, "ACS123")?.id).toBe("prod_case")
  })

  it("returns undefined for empty or unknown query", () => {
    expect(matchOwnedProduct(products, "   ")).toBeUndefined()
    expect(matchOwnedProduct(products, "Nebula Cosmos")).toBeUndefined()
  })
})
