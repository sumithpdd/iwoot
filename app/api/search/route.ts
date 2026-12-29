import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { searchIwoot } from "@/lib/server/search-iwoot"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const { searchParams } = new URL(request.url)
  const query = searchParams.get("q")?.trim() || ""
  if (!query) return badRequest("q is required")
  const result = await searchIwoot(uid, {
    query,
    limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : undefined,
    offset: searchParams.get("offset") ? Number(searchParams.get("offset")) : undefined,
  })
  return NextResponse.json(result)
}
