import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  forbidden,
  badRequest,
} from "@/lib/server/require-auth"
import {
  addProductImageReference,
  getOwnedGroceryProduct,
  setProductThumbnail,
  upsertGroceryProduct,
} from "@/lib/server/grocery-catalogue"

export const runtime = "nodejs"

type Ctx = { params: { id: string } }

export async function GET(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const owned = await getOwnedGroceryProduct(uid, context.params.id)
  if (!owned.ok) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json(owned.product)
}

export async function PATCH(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const owned = await getOwnedGroceryProduct(uid, context.params.id)
  if (!owned.ok) return forbidden()

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }

  if (typeof body.thumbnailUrl === "string" || typeof body.imageReferenceId === "string") {
    const result = await setProductThumbnail(uid, {
      productId: context.params.id,
      thumbnailUrl: typeof body.thumbnailUrl === "string" ? body.thumbnailUrl : undefined,
      imageReferenceId:
        typeof body.imageReferenceId === "string" ? body.imageReferenceId : undefined,
    })
    if (!result.ok) return badRequest(result.error)
  }

  if (typeof body.imageUrl === "string" && body.imageUrl.trim()) {
    const result = await addProductImageReference(uid, {
      productId: context.params.id,
      imageUrl: body.imageUrl,
      matchType: body.matchType === "exact" ? "exact" : "representative",
      source: typeof body.source === "string" ? body.source : undefined,
      setPrimary: body.setPrimary === true,
    })
    if (!result.ok) return badRequest(result.error)
  }

  const product = await upsertGroceryProduct(uid, {
    key: owned.product.key,
    name: typeof body.name === "string" ? body.name : owned.product.name,
    nameEn: typeof body.nameEn === "string" ? body.nameEn : owned.product.nameEn,
    brand: typeof body.brand === "string" ? body.brand : owned.product.brand,
    barcode: typeof body.barcode === "string" ? body.barcode : owned.product.barcode,
    packSize: typeof body.packSize === "number" ? body.packSize : owned.product.packSize,
    unit: typeof body.unit === "string" ? body.unit : owned.product.unit,
    category: typeof body.category === "string" ? body.category : owned.product.category,
  })
  return NextResponse.json(product)
}
