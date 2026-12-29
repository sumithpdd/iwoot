import { describe, expect, it } from "vitest"
import {
  groceryImageQuery,
  groceryPackagingUnconfirmed,
  scoreOpenFactsProduct,
} from "@/lib/utils/grocery-image-query"

describe("grocery image query", () => {
  it("maps walnuts and valnødder to the same representative nut image", () => {
    const english = groceryImageQuery({ name: "SAL. VALNØDDER 250G", nameEn: "Salling walnuts 250 g" })
    const danish = groceryImageQuery({ name: "valnødder" })
    expect(english.searchTerms).toBe("walnuts")
    expect(danish.commonsUrl).toBe(english.commonsUrl)
    expect(english.commonsUrl).toContain("Special:FilePath")
    expect(english.commonsUrl).toContain("Walnuts")
    expect(english.commonsUrl).toContain("width=960")
  })

  it("does not treat unconfirmed juice, pasta, or nappy packs as branded exact matches", () => {
    expect(
      groceryPackagingUnconfirmed({
        name: "FRISK PRESSET 0,5 L",
        nameEn: "Freshly pressed juice 500 ml",
      })
    ).toBe(true)
    expect(groceryImageQuery({ name: "GLUTENFRI PASTA" }).preferOpenFacts).toBe(false)
    expect(
      groceryImageQuery({
        name: "LIBERO TOUCH STR 6",
        brand: "Libero",
      }).unconfirmedPackaging
    ).toBe(true)
    expect(groceryImageQuery({ name: "FRISK PRESSET 0,5 L" }).commonsUrl).toContain("Fresh_juice")
  })

  it("prefers branded Open Facts lookup only when packaging can be searched", () => {
    const milk = groceryImageQuery({
      name: "ØKO ARLA SØDMÆLK 1L",
      nameEn: "Organic Arla whole milk 1 L",
      brand: "Arla",
    })
    expect(milk.preferOpenFacts).toBe(true)
    expect(milk.searchTerms).toBe("whole milk")
  })

  it("scores a branded Denmark milk candidate above an unrelated pack", () => {
    const milk = scoreOpenFactsProduct(
      {
        product_name: "Økologisk sødmælk",
        brands: "Arla",
        quantity: "1 L",
        countries: "Denmark",
        image_front_url: "https://images.openfoodfacts.org/milk.jpg",
      },
      { searchTerms: "whole milk", brand: "Arla", packSize: 1 }
    )
    const other = scoreOpenFactsProduct(
      {
        product_name: "Prince",
        brands: "LU",
        image_front_url: "https://images.openfoodfacts.org/prince.jpg",
      },
      { searchTerms: "whole milk", brand: "Arla", packSize: 1 }
    )
    expect(milk).toBeGreaterThan(other)
    expect(milk).toBeGreaterThanOrEqual(5)
  })
})
