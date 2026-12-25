import { NextResponse } from "next/server"
import { getUidFromRequest, unauthorized } from "@/lib/server/require-auth"
import { groceryOverview } from "@/lib/server/groceries"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const overview = await groceryOverview(uid)
  return NextResponse.json(overview)
}
