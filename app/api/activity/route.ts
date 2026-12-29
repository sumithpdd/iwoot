import { NextResponse } from "next/server"
import { getUidFromRequest, unauthorized } from "@/lib/server/require-auth"
import { listActivity } from "@/lib/server/resale/notes"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const { searchParams } = new URL(request.url)
  return NextResponse.json(
    await listActivity(uid, searchParams.get("entityId") || undefined)
  )
}
