import { NextResponse } from "next/server"
import {
  getAuthContext,
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { createPriceWatch, listPriceWatches } from "@/lib/server/resale/price-watches"
import type { PriceWatchKind } from "@/lib/types/price-watch"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const { searchParams } = new URL(request.url)
  return NextResponse.json(
    await listPriceWatches(uid, {
      productId: searchParams.get("productId") || undefined,
    })
  )
}

export async function POST(request: Request) {
  const auth = await getAuthContext(request)
  if (!auth) return unauthorized()
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }
  const result = await createPriceWatch(auth.uid, {
    productId: typeof body.productId === "string" ? body.productId : undefined,
    query: typeof body.query === "string" ? body.query : undefined,
    retailer: typeof body.retailer === "string" ? body.retailer : undefined,
    url: typeof body.url === "string" ? body.url : undefined,
    targetPrice: typeof body.targetPrice === "number" ? body.targetPrice : undefined,
    currency: typeof body.currency === "string" ? body.currency : undefined,
    followUpDate: typeof body.followUpDate === "string" ? body.followUpDate : undefined,
    restockNotificationRequested: Boolean(body.restockNotificationRequested),
    kind: (body.kind as PriceWatchKind) || "user_requested",
    notes: typeof body.notes === "string" ? body.notes : undefined,
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
