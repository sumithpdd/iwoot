import { NextResponse } from "next/server"
import {
  getAuthContext,
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { createNote, listNotes } from "@/lib/server/resale/notes"
import type { NoteEntityType, NoteType } from "@/lib/types/note"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const { searchParams } = new URL(request.url)
  const result = await listNotes(uid, {
    entityType: (searchParams.get("entityType") as NoteEntityType) || undefined,
    entityId: searchParams.get("entityId") || undefined,
    noteType: (searchParams.get("noteType") as NoteType) || undefined,
    query: searchParams.get("q") || undefined,
    includeArchived: searchParams.get("includeArchived") === "1",
    order: searchParams.get("order") === "asc" ? "asc" : "desc",
    limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : undefined,
    offset: searchParams.get("offset") ? Number(searchParams.get("offset")) : undefined,
  })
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
  const result = await createNote(auth.uid, {
    title: String(body.title || ""),
    bodyMarkdown: String(body.bodyMarkdown || ""),
    entityType: body.entityType as NoteEntityType,
    entityId: String(body.entityId || ""),
    noteType: body.noteType as NoteType | undefined,
    eventDate: (body.eventDate as string | null | undefined) ?? undefined,
    eventDateUnknown: Boolean(body.eventDateUnknown),
    author: auth.email,
    sourceType: "user",
    sourceLinks: Array.isArray(body.sourceLinks) ? (body.sourceLinks as string[]) : undefined,
    attachmentIds: Array.isArray(body.attachmentIds)
      ? (body.attachmentIds as string[])
      : undefined,
    tagIds: Array.isArray(body.tagIds) ? (body.tagIds as string[]) : undefined,
    pinned: Boolean(body.pinned),
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
