import "server-only"
import type { GroceryImageMatchType } from "@/lib/types/grocery-product"
import type { GroceryProduct } from "@/lib/types/grocery-product"
import {
  groceryImageQuery,
  scoreOpenFactsProduct,
} from "@/lib/utils/grocery-image-query"
import { assertSafeRemoteUrl } from "@/lib/utils/ssrf"

const USER_AGENT = "IWOOT/1.0 (personal inventory; image import)"

export interface GroceryImageCandidate {
  imageUrl: string
  source: string
  sourceUrl: string
  matchType: GroceryImageMatchType
  confidence: number
}

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

function imageFromProduct(product: Record<string, unknown> | undefined): string | undefined {
  const url =
    (typeof product?.image_front_url === "string" && product.image_front_url) ||
    (typeof product?.image_url === "string" && product.image_url) ||
    ""
  if (!url) return undefined
  try {
    assertSafeRemoteUrl(url)
    return url
  } catch {
    return undefined
  }
}

async function lookupBarcode(barcode: string): Promise<GroceryImageCandidate | null> {
  const hosts = [
    "https://world.openfoodfacts.org",
    "https://world.openproductsfacts.org",
  ]
  for (const host of hosts) {
    const data = (await fetchJson(
      `${host}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=code,product_name,image_front_url,image_url`
    )) as { product?: Record<string, unknown> } | null
    const imageUrl = imageFromProduct(data?.product)
    if (imageUrl) {
      return {
        imageUrl,
        source: host.includes("openproduct") ? "open_products_facts" : "open_food_facts",
        sourceUrl: `${host}/product/${barcode}`,
        matchType: "exact",
        confidence: 0.95,
      }
    }
  }
  return null
}

async function searchBranded(
  product: GroceryProduct,
  searchTerms: string
): Promise<GroceryImageCandidate | null> {
  const brand = product.brand?.trim()
  if (!brand) return null
  const hosts = [
    "https://world.openfoodfacts.org",
    "https://world.openproductsfacts.org",
  ]
  let best: { score: number; candidate: GroceryImageCandidate } | null = null
  for (const host of hosts) {
    const data = (await fetchJson(
      `${host}/api/v2/search?brands_tags=${encodeURIComponent(brand.toLowerCase())}&page_size=20&fields=code,product_name,brands,quantity,countries,image_front_url,image_url`
    )) as { products?: Array<Record<string, unknown>> } | null
    for (const row of data?.products || []) {
      const imageUrl = imageFromProduct(row)
      if (!imageUrl) continue
      const score = scoreOpenFactsProduct(
        {
          product_name: typeof row.product_name === "string" ? row.product_name : undefined,
          brands: typeof row.brands === "string" ? row.brands : undefined,
          quantity: typeof row.quantity === "string" ? row.quantity : undefined,
          countries: typeof row.countries === "string" ? row.countries : undefined,
          image_front_url: imageUrl,
        },
        { searchTerms, brand, packSize: product.packSize }
      )
      if (score < 5) continue
      const code = typeof row.code === "string" ? row.code : ""
      const candidate: GroceryImageCandidate = {
        imageUrl,
        source: host.includes("openproduct") ? "open_products_facts" : "open_food_facts",
        sourceUrl: code ? `${host}/product/${code}` : host,
        matchType: "representative",
        confidence: Math.min(0.75, 0.45 + score / 20),
      }
      if (!best || score > best.score) best = { score, candidate }
    }
  }
  return best?.candidate ?? null
}

export async function discoverGroceryProductImage(
  product: GroceryProduct
): Promise<GroceryImageCandidate | null> {
  const barcode = product.barcode?.replace(/\s+/g, "")
  if (barcode) {
    const exact = await lookupBarcode(barcode)
    if (exact) return exact
  }

  const query = groceryImageQuery(product)
  if (query.preferOpenFacts) {
    const branded = await searchBranded(product, query.searchTerms)
    if (branded) return branded
  }

  if (query.commonsUrl) {
    assertSafeRemoteUrl(query.commonsUrl)
    return {
      imageUrl: query.commonsUrl,
      source: "wikimedia_commons",
      sourceUrl: query.commonsUrl,
      matchType: "representative",
      confidence: query.unconfirmedPackaging ? 0.35 : 0.45,
    }
  }
  return null
}
