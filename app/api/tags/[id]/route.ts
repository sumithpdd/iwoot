import { NextResponse } from "next/server"
import { getAuthContext, unauthorized, badRequest } from "@/lib/server/require-auth"
import { mergeTags, renameTag } from "@/lib/server/resale/tags"

export const runtime = "nodejs"
type Ctx = { params: { id: string } }

export async function PATCH(request: Request, context: Ctx) {
  const auth = await getAuthContext(request)
  if (!auth) return unauthorized()
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }
  if (typeof body.mergeIntoTagId === "string") {
    const merged = await mergeTags(auth.uid, {
      sourceTagId: context.params.id,
      targetTagId: body.mergeIntoTagId,
    })
    if (!merged.ok) return badRequest(merged.error)
    return NextResponse.json(merged)
  }
  const result = await renameTag(auth.uid, {
    tagId: context.params.id,
    displayName: typeof body.displayName === "string" ? body.displayName : undefined,
    colour: typeof body.colour === "string" ? body.colour : undefined,
    description: typeof body.description === "string" ? body.description : undefined,
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
