import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import {
  searchGroceryProducts,
  upsertGroceryProduct,
} from "@/lib/server/grocery-catalogue"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const query = new URL(request.url).searchParams.get("q")?.trim() || undefined
  const products = await searchGroceryProducts(uid, query)
  return NextResponse.json({ count: products.length, products })
}

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }
  const name = typeof body.name === "string" ? body.name.trim() : ""
  if (!name) return badRequest("name is required")
  const product = await upsertGroceryProduct(uid, {
    name,
    key: typeof body.key === "string" ? body.key : undefined,
    nameEn: typeof body.nameEn === "string" ? body.nameEn : undefined,
    brand: typeof body.brand === "string" ? body.brand : undefined,
    barcode: typeof body.barcode === "string" ? body.barcode : undefined,
    packSize: typeof body.packSize === "number" ? body.packSize : undefined,
    unit: typeof body.unit === "string" ? body.unit : undefined,
    category: typeof body.category === "string" ? body.category : undefined,
    aliases: Array.isArray(body.aliases)
      ? body.aliases.filter((value): value is string => typeof value === "string")
      : undefined,
  })
  return NextResponse.json(product)
}
