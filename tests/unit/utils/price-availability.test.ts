import { describe, expect, it } from "vitest"
import {
  cheapestAvailableDeal,
  isCurrentlyAvailableDeal,
} from "@/lib/utils/price-availability"
import type { PriceBenchmark } from "@/lib/types/want-research"

const base: PriceBenchmark = {
  id: "1",
  itemLabel: "Beosound A5",
  venue: "Smart Home Sounds",
  priceGbp: 899,
  lastCheckedIso: "2026-12-28",
}

describe("price availability", () => {
  it("does not treat out-of-stock or historical offers as current deals", () => {
    expect(
      isCurrentlyAvailableDeal({ ...base, stockStatus: "out_of_stock" })
    ).toBe(false)
    expect(
      isCurrentlyAvailableDeal({
        ...base,
        priceGbp: 649,
        condition: "open_box",
        historical: true,
        verificationStatus: "historical",
      })
    ).toBe(false)
    expect(
      isCurrentlyAvailableDeal({
        ...base,
        stockStatus: "in_stock",
        verificationStatus: "verified",
      })
    ).toBe(true)
  })

  it("treats legacy benchmark notes that say out of stock as unavailable", () => {
    expect(
      isCurrentlyAvailableDeal({
        ...base,
        itemLabel: "Beosound A5 — from price, out of stock",
        notes: "Live product page verified from £899, out of stock",
      })
    ).toBe(false)
  })

  it("returns no cheapest current deal when the second A5 is out of stock", () => {
    const deal = cheapestAvailableDeal([
      { ...base, id: "list", priceGbp: 899, stockStatus: "out_of_stock" },
      {
        ...base,
        id: "open",
        priceGbp: 649,
        historical: true,
        verificationStatus: "unverified",
        condition: "open_box",
      },
    ])
    expect(deal).toBeNull()
  })

  it("does not treat sold listings or unverified conditional offers as current deals", () => {
    expect(
      isCurrentlyAvailableDeal({
        ...base,
        venue: "Gumtree",
        priceGbp: 150,
        notes: "Gumtree listing marked SOLD. Collection only.",
        itemLabel: "Exact model sold - excellent condition",
      })
    ).toBe(false)
    expect(
      isCurrentlyAvailableDeal({
        ...base,
        venue: "Smart Home Sounds",
        notes: "Extra 10% on selected bundles only; not verified for bar.",
      })
    ).toBe(false)
    expect(
      isCurrentlyAvailableDeal({
        ...base,
        venue: "Samsung UK Networks/EPP",
        notes: "User-observed account-specific basket/product price; confirm at checkout.",
      })
    ).toBe(false)
    expect(
      isCurrentlyAvailableDeal({
        ...base,
        venue: "Richer Sounds",
        notes: "Trade-in up to 30% off RRP subject to eligibility.",
      })
    ).toBe(false)
  })
})
