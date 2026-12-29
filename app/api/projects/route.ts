import { NextResponse } from "next/server"
import { getUidFromRequest, unauthorized } from "@/lib/server/require-auth"
import { getProjectOverview, getResearchTimeline } from "@/lib/server/resale/projects"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const { searchParams } = new URL(request.url)
  if (searchParams.get("timeline") === "1") {
    const result = await getResearchTimeline(uid, {
      tagId: searchParams.get("tagId") || undefined,
      query: searchParams.get("q") || undefined,
      productId: searchParams.get("productId") || undefined,
    })
    return NextResponse.json(result)
  }
  const result = await getProjectOverview(uid, {
    tagId: searchParams.get("tagId") || undefined,
    query: searchParams.get("q") || undefined,
  })
  if (!result.ok) return NextResponse.json(result, { status: 404 })
  return NextResponse.json(result)
}
