import { NextResponse } from "next/server"
import { getUidFromRequest, unauthorized, badRequest } from "@/lib/server/require-auth"
import { getNoteHistory, restoreNoteRevision } from "@/lib/server/resale/notes"

export const runtime = "nodejs"
type Ctx = { params: { id: string } }

export async function GET(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const result = await getNoteHistory(uid, context.params.id)
  if (!result.ok) return NextResponse.json(result, { status: 404 })
  return NextResponse.json(result)
}

export async function POST(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  let body: { revisionNumber?: number }
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }
  if (typeof body.revisionNumber !== "number") {
    return badRequest("revisionNumber is required")
  }
  const result = await restoreNoteRevision(uid, {
    noteId: context.params.id,
    revisionNumber: body.revisionNumber,
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
