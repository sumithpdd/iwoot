import type { HaveProduct, Product, WantProduct } from "@/lib/types/product"

export const TEST_UID = "user_test_uid"
export const OTHER_UID = "user_other_uid"

type HaveOverrides = Partial<HaveProduct> & { id: string }
type WantOverrides = Partial<WantProduct> & { id: string }

/** Minimal owned (have) product for unit tests. */
export function makeHaveProduct(overrides: HaveOverrides): HaveProduct {
  return {
    type: "have",
    name: "iPhone Duo 1TB",
    brand: "Apple",
    website: "https://www.apple.com",
    originalPrice: 0,
    priceBought: 0,
    priceBoughtUnknown: true,
    date: "2026-12-09",
    userId: TEST_UID,
    ownershipStatus: "owned",
    listingStatus: "not_listed",
    disposition: "kept",
    ...overrides,
  }
}

/** Minimal want product for unit tests. */
export function makeWantProduct(overrides: WantOverrides): WantProduct {
  return {
    type: "want",
    name: "MacBook Pro 16",
    brand: "Apple",
    website: "https://www.apple.com",
    originalPrice: 2499,
    date: "2026-11-01",
    userId: TEST_UID,
    buyingStage: "researching",
    ...overrides,
  }
}

/** Spigen accessory fixtures used in MCP acceptance scenarios. */
export function makeAccessoryFixtures(phoneId: string): {
  phone: HaveProduct
  caseItem: HaveProduct
  glass: HaveProduct
} {
  const phone = makeHaveProduct({
    id: phoneId,
    name: "iPhone Duo 1TB",
    color: "Night Sky",
    orderReference: "150333578",
    retailer: "iD Mobile / Currys",
    ownershipStatus: "owned",
  })
  const caseItem = makeHaveProduct({
    id: "prod_case",
    name: "Ultra Hybrid Pro S MagFit",
    brand: "Spigen",
    website: "https://www.spigen.com",
    priceBought: 34.99,
    priceBoughtUnknown: false,
    originalPrice: 34.99,
    color: "Clear White",
    ownershipStatus: "ordered",
    orderReference: "203-9640329-4709911",
    retailer: "Amazon UK",
  })
  const glass = makeHaveProduct({
    id: "prod_glass",
    name: "EZ Fit Pro Screen Protector",
    brand: "Spigen",
    website: "https://www.spigen.com",
    priceBought: 18.39,
    priceBoughtUnknown: false,
    originalPrice: 18.39,
    ownershipStatus: "ordered",
    orderReference: "203-9640329-4709911",
    retailer: "Amazon UK",
  })
  return { phone, caseItem, glass }
}

export function asProductList(
  ...items: Array<HaveProduct | WantProduct>
): Product[] {
  return items
}
