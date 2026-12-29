import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { fillMissingGroceryImages } from "@/lib/server/grocery-catalogue"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  let body: { limit?: unknown; productId?: unknown } = {}
  try {
    const text = await request.text()
    if (text.trim()) body = JSON.parse(text) as { limit?: unknown; productId?: unknown }
  } catch {
    return badRequest("Invalid JSON body")
  }

  const limit = typeof body.limit === "number" ? body.limit : undefined
  const productId = typeof body.productId === "string" ? body.productId : undefined
  const result = await fillMissingGroceryImages(uid, { limit, productId })
  return NextResponse.json(result)
}
