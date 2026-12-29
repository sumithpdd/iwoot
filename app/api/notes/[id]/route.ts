import { NextResponse } from "next/server"
import {
  getAuthContext,
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { getNote, updateNote } from "@/lib/server/resale/notes"
import type { NoteType } from "@/lib/types/note"

export const runtime = "nodejs"
type Ctx = { params: { id: string } }

export async function GET(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const result = await getNote(uid, context.params.id)
  if (!result.ok) return NextResponse.json(result, { status: 404 })
  return NextResponse.json(result)
}

export async function PATCH(request: Request, context: Ctx) {
  const auth = await getAuthContext(request)
  if (!auth) return unauthorized()
  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }
  const result = await updateNote(auth.uid, {
    noteId: context.params.id,
    title: typeof body.title === "string" ? body.title : undefined,
    bodyMarkdown: typeof body.bodyMarkdown === "string" ? body.bodyMarkdown : undefined,
    noteType: body.noteType as NoteType | undefined,
    eventDate: body.eventDate as string | null | undefined,
    eventDateUnknown:
      typeof body.eventDateUnknown === "boolean" ? body.eventDateUnknown : undefined,
    sourceLinks: Array.isArray(body.sourceLinks) ? (body.sourceLinks as string[]) : undefined,
    attachmentIds: Array.isArray(body.attachmentIds)
      ? (body.attachmentIds as string[])
      : undefined,
    tagIds: Array.isArray(body.tagIds) ? (body.tagIds as string[]) : undefined,
    pinned: typeof body.pinned === "boolean" ? body.pinned : undefined,
    archived: typeof body.archived === "boolean" ? body.archived : undefined,
    sourceType: "user",
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
