import { NextResponse } from "next/server"
import {
  getAuthContext,
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { createTag, listTags } from "@/lib/server/resale/tags"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  return NextResponse.json(await listTags(uid))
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
  const result = await createTag(auth.uid, {
    displayName: String(body.displayName || ""),
    colour: typeof body.colour === "string" ? body.colour : undefined,
    description: typeof body.description === "string" ? body.description : undefined,
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
