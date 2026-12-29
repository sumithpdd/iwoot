import { describe, expect, it } from "vitest"
import { cheapestAvailableDeal } from "@/lib/utils/price-availability"
import { estimateProjectBudget } from "@/lib/utils/project-budget"
import { makeHaveProduct, makeWantProduct } from "@/tests/fixtures/products"

describe("Beosound A5 acceptance facts", () => {
  it("keeps the owned Nordic Weave purchase distinct from the wanted second unit", () => {
    const owned = makeHaveProduct({
      id: "a5-owned",
      name: "Beosound A5 Nordic Weave",
      brand: "Bang & Olufsen",
      priceBought: 978.6,
      priceBoughtUnknown: false,
      date: "2026-04-13",
      purchaseLocation: "Copenhagen Airport",
      tagIds: ["he2027"],
    })
    const wanted = makeWantProduct({
      id: "a5-want",
      name: "Beosound A5 Nordic Weave stereo pair",
      brand: "Bang & Olufsen",
      currentPrice: 899,
      targetPrice: 799,
      tagIds: ["he2027"],
      serialNumber: undefined,
      condition: undefined,
      priceBenchmarks: [
        {
          id: "shs",
          itemLabel: "Beosound A5",
          venue: "Smart Home Sounds",
          retailer: "Smart Home Sounds",
          priceGbp: 899,
          url: "https://www.smarthomesounds.co.uk/beosound-a5",
          lastCheckedIso: "2026-12-28",
          stockStatus: "out_of_stock",
          condition: "brand_new",
          verificationStatus: "verified",
        },
        {
          id: "open",
          itemLabel: "Beosound A5 Nordic Weave open box",
          venue: "Smart Home Sounds",
          priceGbp: 649,
          url: "https://www.smarthomesounds.co.uk/clearance-beosound-a5-nordic-weave",
          lastCheckedIso: "2026-12-28",
          stockStatus: "unknown",
          condition: "open_box",
          historical: true,
          verificationStatus: "unverified",
        },
      ],
    })
    expect(owned.type).toBe("have")
    expect(wanted.type).toBe("want")
    expect(owned.priceBought).toBe(978.6)
    expect(wanted.serialNumber).toBeUndefined()
    expect(cheapestAvailableDeal(wanted.priceBenchmarks)).toBeNull()
    const budget = estimateProjectBudget([owned, wanted])
    expect(budget.grossUpgradeCost).toBe(899)
    expect(budget.lines.find((line) => line.productId === "a5-owned")?.counted).toBe(false)
  })
})
