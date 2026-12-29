import { NextResponse } from "next/server"
import { getUidFromRequest, unauthorized, badRequest } from "@/lib/server/require-auth"
import { listPriceHistory, recordStockStatus } from "@/lib/server/resale/price-watches"
import type { PriceStockStatus } from "@/lib/types/want-research"

export const runtime = "nodejs"
type Ctx = { params: { id: string } }

export async function GET(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const result = await listPriceHistory(uid, { productId: context.params.id })
  if (!result.ok) return NextResponse.json(result, { status: 404 })
  return NextResponse.json(result)
}

export async function POST(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }
  if (typeof body.stockStatus !== "string") return badRequest("stockStatus is required")
  const result = await recordStockStatus(uid, {
    productId: context.params.id,
    benchmarkId: typeof body.benchmarkId === "string" ? body.benchmarkId : undefined,
    stockStatus: body.stockStatus as PriceStockStatus,
    historical: Boolean(body.historical),
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
