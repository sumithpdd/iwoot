import { NextResponse } from "next/server"
import { getAuthContext, unauthorized, badRequest } from "@/lib/server/require-auth"
import { assignTag, removeTag, searchByTag } from "@/lib/server/resale/tags"
import { TAG_TARGET_TYPES, type TagTargetType } from "@/lib/types/tag"

export const runtime = "nodejs"

function isTargetType(value: unknown): value is TagTargetType {
  return typeof value === "string" && (TAG_TARGET_TYPES as readonly string[]).includes(value)
}

export async function GET(request: Request) {
  const auth = await getAuthContext(request)
  if (!auth) return unauthorized()
  const { searchParams } = new URL(request.url)
  const result = await searchByTag(auth.uid, {
    tagId: searchParams.get("tagId") || undefined,
    slug: searchParams.get("slug") || undefined,
    query: searchParams.get("q") || undefined,
  })
  if (!result.ok) return NextResponse.json(result, { status: 404 })
  return NextResponse.json(result)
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
  if (typeof body.tagId !== "string" || !isTargetType(body.targetType) || typeof body.targetId !== "string") {
    return badRequest("tagId, targetType and targetId are required")
  }
  const action = body.action === "remove" ? removeTag : assignTag
  const result = await action(auth.uid, {
    tagId: body.tagId,
    targetType: body.targetType,
    targetId: body.targetId,
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
