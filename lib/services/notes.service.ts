import { apiRequest } from "@/lib/api/http"
import type { StructuredNote } from "@/lib/types/note"

export class NotesService {
  static async list(
    getToken: () => Promise<string | null>,
    params: {
      entityType?: string
      entityId?: string
      q?: string
      noteType?: string
      order?: "asc" | "desc"
      includeArchived?: boolean
    } = {}
  ) {
    const qs = new URLSearchParams()
    if (params.entityType) qs.set("entityType", params.entityType)
    if (params.entityId) qs.set("entityId", params.entityId)
    if (params.q) qs.set("q", params.q)
    if (params.noteType) qs.set("noteType", params.noteType)
    if (params.order) qs.set("order", params.order)
    if (params.includeArchived) qs.set("includeArchived", "1")
    const suffix = qs.toString() ? `?${qs.toString()}` : ""
    return apiRequest<{ ok: boolean; notes: StructuredNote[]; total: number }>(
      getToken,
      `/api/notes${suffix}`
    )
  }

  static async create(
    getToken: () => Promise<string | null>,
    body: Record<string, unknown>
  ) {
    return apiRequest(getToken, "/api/notes", {
      method: "POST",
      body: JSON.stringify(body),
    })
  }

  static async update(
    getToken: () => Promise<string | null>,
    noteId: string,
    body: Record<string, unknown>
  ) {
    return apiRequest(getToken, `/api/notes/${encodeURIComponent(noteId)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
  }

  static async history(getToken: () => Promise<string | null>, noteId: string) {
    return apiRequest(getToken, `/api/notes/${encodeURIComponent(noteId)}/history`)
  }

  static async restore(
    getToken: () => Promise<string | null>,
    noteId: string,
    revisionNumber: number
  ) {
    return apiRequest(getToken, `/api/notes/${encodeURIComponent(noteId)}/history`, {
      method: "POST",
      body: JSON.stringify({ revisionNumber }),
    })
  }
}
