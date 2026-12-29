import { describe, expect, it } from "vitest"
import { estimateProjectBudget, withInferredTvAlternatives } from "@/lib/utils/project-budget"
import { makeHaveProduct, makeWantProduct } from "@/tests/fixtures/products"

describe("estimateProjectBudget", () => {
  it("does not add alternative TV prices together", () => {
    const budget = estimateProjectBudget([
      makeWantProduct({
        id: "sony",
        name: "BRAVIA 9 II",
        brand: "Sony",
        currentPrice: 3499,
        alternativeGroupId: "tv-75",
        buyingStage: "shortlisted",
      }),
      makeWantProduct({
        id: "r95",
        name: "R95H",
        brand: "Samsung",
        currentPrice: 3299,
        alternativeGroupId: "tv-75",
      }),
      makeWantProduct({
        id: "qn990",
        name: "QN990F",
        brand: "Samsung",
        currentPrice: 4999,
        alternativeGroupId: "tv-75",
      }),
    ])
    expect(budget.grossUpgradeCost).toBe(3499)
    expect(budget.uncountedAlternativeTotal).toBe(3299 + 4999)
    expect(budget.lines.filter((line) => line.counted)).toHaveLength(1)
  })

  it("counts a purchase-group member once and labels resale separately", () => {
    const budget = estimateProjectBudget([
      makeHaveProduct({
        id: "arc",
        name: "Arc",
        brand: "Sonos",
        priceBought: 799,
        priceBoughtUnknown: false,
        originalPrice: 400,
        listingStatus: "selling",
        disposition: "selling",
      }),
      makeWantProduct({
        id: "ultra",
        name: "Arc Ultra",
        brand: "Sonos",
        currentPrice: 999,
      }),
    ])
    expect(budget.grossUpgradeCost).toBe(999)
    expect(budget.estimatedResaleProceeds).toBe(400)
    expect(budget.netUpgradeCost).toBe(599)
    expect(budget.labels.net).toMatch(/estimate/i)
  })

  it("infers 75-inch TV wants as alternatives when groups are not stored yet", () => {
    const grouped = withInferredTvAlternatives([
      makeWantProduct({
        id: "sony",
        name: "BRAVIA 9 II 75-inch TV",
        brand: "Sony",
        currentPrice: 3499,
      }),
      makeWantProduct({
        id: "r95",
        name: "R95H 75-inch TV",
        brand: "Samsung",
        currentPrice: 3299,
      }),
    ])
    const budget = estimateProjectBudget(grouped)
    expect(budget.grossUpgradeCost).toBe(3299)
    expect(budget.lines.filter((line) => line.counted)).toHaveLength(1)
    expect(budget.selectedAlternatives[0]?.name).toMatch(/R95H/)
  })

  it("labels conditional and out-of-stock counted prices and names the selected alternative", () => {
    const budget = estimateProjectBudget([
      makeWantProduct({
        id: "a5",
        name: "second A5",
        brand: "B&O",
        currentPrice: 899,
        priceBenchmarks: [
          {
            id: "oos",
            itemLabel: "A5 from price",
            venue: "Smart Home Sounds",
            priceGbp: 899,
            lastCheckedIso: "2026-12-28",
            stockStatus: "out_of_stock",
          },
        ],
      }),
      makeWantProduct({
        id: "r95",
        name: "R95H 75-inch TV",
        brand: "Samsung",
        currentPrice: 2799.3,
        buyingStage: "shortlisted",
        alternativeGroupId: "tv-75",
        priceBenchmarks: [
          {
            id: "epp",
            itemLabel: "R95H EPP",
            venue: "Samsung UK Networks/EPP",
            priceGbp: 2799.3,
            lastCheckedIso: "2026-12-28",
            notes: "User-observed account-specific basket/product price; confirm at checkout.",
          },
          {
            id: "currys",
            itemLabel: "R95H public",
            venue: "Currys",
            priceGbp: 3599,
            lastCheckedIso: "2026-12-12",
            notes: "Five-year guarantee shown.",
          },
        ],
      }),
      makeWantProduct({
        id: "sony",
        name: "BRAVIA 9 II 75-inch TV",
        brand: "Sony",
        currentPrice: 3999,
        buyingStage: "shortlisted",
        alternativeGroupId: "tv-75",
      }),
    ])
    expect(budget.selectedAlternatives[0]?.productId).toBe("r95")
    expect(budget.selectedAlternatives[0]?.otherShortlisted.join(" ")).toMatch(/BRAVIA/)
    expect(budget.lines.find((line) => line.productId === "a5")?.offerKind).toBe("out_of_stock")
    expect(budget.lines.find((line) => line.productId === "r95")?.offerKind).toBe("conditional")
    expect(budget.assumptions.join(" ")).toMatch(/conditional/)
    expect(budget.assumptions.join(" ")).toMatch(/out of stock/)
  })
})
