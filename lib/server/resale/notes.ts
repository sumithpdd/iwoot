import "server-only"
import {
  createActivityEventDoc,
  createNoteDoc,
  createNoteRevisionDoc,
  getNoteById,
  listActivityEventsByUser,
  listNoteRevisions,
  listNotesByUser,
  updateNoteDoc,
} from "@/lib/server/repositories/notes.repository"
import {
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import {
  NOTE_SCHEMA_VERSION,
  type NoteEntityType,
  type NoteSourceType,
  type NoteType,
  type StructuredNote,
} from "@/lib/types/note"
import { isNoteEntityType, isNoteType, validateNoteInput } from "@/lib/validators/note.validator"
import { markdownPreview } from "@/lib/utils/markdown-preview"
import { unifiedNoteDiff } from "@/lib/utils/note-diff"

function owns(note: StructuredNote | null, uid: string): note is StructuredNote {
  return Boolean(note && note.ownerId === uid)
}

async function recordActivity(
  uid: string,
  input: {
    entityType: NoteEntityType | "tag" | "price_watch"
    entityId: string
    action: string
    summary: string
    sourceType: NoteSourceType
    before?: Record<string, unknown>
    after?: Record<string, unknown>
  }
) {
  await createActivityEventDoc({
    ownerId: uid,
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    summary: input.summary,
    createdAt: new Date().toISOString(),
    sourceType: input.sourceType,
    before: input.before,
    after: input.after,
  })
}

async function snapshotRevision(note: StructuredNote) {
  await createNoteRevisionDoc({
    ownerId: note.ownerId,
    noteId: note.id!,
    revisionNumber: note.revisionNumber,
    title: note.title,
    bodyMarkdown: note.bodyMarkdown,
    noteType: note.noteType,
    eventDate: note.eventDate ?? null,
    createdAt: new Date().toISOString(),
    author: note.author,
    sourceType: note.sourceType,
  })
}

async function refreshProductPreview(uid: string, productId: string) {
  const product = await getProductById(productId)
  if (!product || product.userId !== uid) return
  const notes = (await listNotesByUser(uid))
    .filter(
      (note) =>
        note.entityType === "product" &&
        note.entityId === productId &&
        !note.archived
    )
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
  const latest = notes[0]
  const preview = latest
    ? markdownPreview(latest.bodyMarkdown)
    : markdownPreview(product.notes || "")
  await updateProductDoc(productId, { notesPreview: preview || null })
}

function virtualLegacyNote(
  uid: string,
  productId: string,
  notes: string
): StructuredNote {
  return {
    id: `legacy:${productId}`,
    ownerId: uid,
    schemaVersion: NOTE_SCHEMA_VERSION,
    title: "Legacy note",
    bodyMarkdown: notes,
    entityType: "product",
    entityId: productId,
    noteType: "legacy",
    eventDate: null,
    eventDateUnknown: true,
    sourceType: "unknown",
    revisionNumber: 1,
    archived: false,
    pinned: false,
  }
}

export async function createNote(
  uid: string,
  input: {
    title: string
    bodyMarkdown: string
    entityType: NoteEntityType
    entityId: string
    noteType?: NoteType
    eventDate?: string | null
    eventDateUnknown?: boolean
    author?: string
    sourceType?: NoteSourceType
    sourceLinks?: string[]
    attachmentIds?: string[]
    tagIds?: string[]
    pinned?: boolean
  }
) {
  const validation = validateNoteInput(input)
  if (!validation.valid) return { ok: false as const, error: validation.errors.join(", ") }
  if (input.entityType === "product") {
    const product = await getProductById(input.entityId)
    if (!product || product.userId !== uid) {
      return { ok: false as const, error: "Product not found" }
    }
  }
  const id = await createNoteDoc({
    ownerId: uid,
    schemaVersion: NOTE_SCHEMA_VERSION,
    title: input.title.trim(),
    bodyMarkdown: input.bodyMarkdown.trim(),
    entityType: input.entityType,
    entityId: input.entityId.trim(),
    noteType: input.noteType || "general",
    eventDate: input.eventDate ?? null,
    eventDateUnknown: input.eventDateUnknown ?? !input.eventDate,
    author: input.author,
    sourceType: input.sourceType || "user",
    sourceLinks: input.sourceLinks || [],
    attachmentIds: input.attachmentIds || [],
    tagIds: input.tagIds || [],
    revisionNumber: 1,
    pinned: Boolean(input.pinned),
    archived: false,
  })
  const note = await getNoteById(id)
  if (note) await snapshotRevision(note)
  if (input.entityType === "product") {
    await refreshProductPreview(uid, input.entityId)
  }
  await recordActivity(uid, {
    entityType: input.entityType,
    entityId: input.entityId,
    action: "note_created",
    summary: `Created note “${input.title.trim()}”`,
    sourceType: input.sourceType || "user",
  })
  return { ok: true as const, note: { ...note, id } }
}

export async function listNotes(
  uid: string,
  input: {
    entityType?: NoteEntityType
    entityId?: string
    noteType?: NoteType
    query?: string
    includeArchived?: boolean
    order?: "asc" | "desc"
    limit?: number
    offset?: number
  } = {}
) {
  let notes = await listNotesByUser(uid)
  if (input.entityType) notes = notes.filter((n) => n.entityType === input.entityType)
  if (input.entityId) notes = notes.filter((n) => n.entityId === input.entityId)
  if (input.noteType) notes = notes.filter((n) => n.noteType === input.noteType)
  if (!input.includeArchived) notes = notes.filter((n) => !n.archived)
  if (input.query?.trim()) {
    const q = input.query.trim().toLowerCase()
    notes = notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.bodyMarkdown.toLowerCase().includes(q)
    )
  }

  if (
    input.entityType === "product" &&
    input.entityId &&
    (!input.noteType || input.noteType === "legacy")
  ) {
    const hasLegacy = notes.some((n) => n.noteType === "legacy" || n.id === `legacy:${input.entityId}`)
    const alreadyStructured = notes.some(
      (n) => n.entityType === "product" && n.entityId === input.entityId
    )
    if (!hasLegacy && !alreadyStructured) {
      const product = await getProductById(input.entityId)
      if (
        product &&
        product.userId === uid &&
        product.notes?.trim() &&
        !product.notesLegacySnapshot
      ) {
        const virtual = virtualLegacyNote(uid, input.entityId, product.notes)
        const q = input.query?.trim().toLowerCase()
        if (!q || virtual.title.toLowerCase().includes(q) || virtual.bodyMarkdown.toLowerCase().includes(q)) {
          notes = [virtual, ...notes]
        }
      }
    }
  }

  const dir = input.order === "asc" ? 1 : -1
  notes.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
    const aDate = a.eventDate || a.createdAt || ""
    const bDate = b.eventDate || b.createdAt || ""
    return aDate.localeCompare(bDate) * dir
  })
  const offset = Math.max(input.offset ?? 0, 0)
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100)
  return {
    ok: true as const,
    total: notes.length,
    offset,
    limit,
    notes: notes.slice(offset, offset + limit),
  }
}

export async function getNote(uid: string, noteId: string) {
  if (noteId.startsWith("legacy:")) {
    const productId = noteId.slice("legacy:".length)
    const product = await getProductById(productId)
    if (!product || product.userId !== uid || !product.notes) {
      return { ok: false as const, error: "Note not found" }
    }
    return { ok: true as const, note: virtualLegacyNote(uid, productId, product.notes), virtual: true }
  }
  const note = await getNoteById(noteId)
  if (!owns(note, uid)) return { ok: false as const, error: "Note not found" }
  return { ok: true as const, note }
}

export async function updateNote(
  uid: string,
  input: {
    noteId: string
    title?: string
    bodyMarkdown?: string
    noteType?: NoteType
    eventDate?: string | null
    eventDateUnknown?: boolean
    sourceLinks?: string[]
    attachmentIds?: string[]
    tagIds?: string[]
    pinned?: boolean
    archived?: boolean
    sourceType?: NoteSourceType
  }
) {
  if (input.noteId.startsWith("legacy:")) {
    return {
      ok: false as const,
      error: "Legacy notes must be migrated before they can be edited as structured notes",
    }
  }
  const existing = await getNoteById(input.noteId)
  if (!owns(existing, uid)) return { ok: false as const, error: "Note not found" }
  if (input.noteType && !isNoteType(input.noteType)) {
    return { ok: false as const, error: "noteType is invalid" }
  }
  await snapshotRevision(existing)
  const nextRevision = existing.revisionNumber + 1
  const updates: Record<string, unknown> = { revisionNumber: nextRevision }
  if (input.title !== undefined) updates.title = input.title.trim()
  if (input.bodyMarkdown !== undefined) updates.bodyMarkdown = input.bodyMarkdown.trim()
  if (input.noteType !== undefined) updates.noteType = input.noteType
  if (input.eventDate !== undefined) updates.eventDate = input.eventDate
  if (input.eventDateUnknown !== undefined) updates.eventDateUnknown = input.eventDateUnknown
  if (input.sourceLinks !== undefined) updates.sourceLinks = input.sourceLinks
  if (input.attachmentIds !== undefined) updates.attachmentIds = input.attachmentIds
  if (input.tagIds !== undefined) updates.tagIds = input.tagIds
  if (input.pinned !== undefined) updates.pinned = input.pinned
  if (input.archived !== undefined) {
    updates.archived = input.archived
    updates.archivedAt = input.archived ? new Date().toISOString() : null
  }
  await updateNoteDoc(existing.id!, updates)
  const note = await getNoteById(existing.id!)
  if (note && existing.entityType === "product") {
    await refreshProductPreview(uid, existing.entityId)
  }
  await recordActivity(uid, {
    entityType: existing.entityType,
    entityId: existing.entityId,
    action: input.archived ? "note_archived" : "note_updated",
    summary: `Updated note “${existing.title}”`,
    sourceType: input.sourceType || "user",
    before: { title: existing.title, bodyMarkdown: existing.bodyMarkdown, revisionNumber: existing.revisionNumber },
    after: { title: note?.title, bodyMarkdown: note?.bodyMarkdown, revisionNumber: nextRevision },
  })
  return { ok: true as const, note }
}

export async function getNoteHistory(uid: string, noteId: string) {
  const got = await getNote(uid, noteId)
  if (!got.ok) return got
  if (noteId.startsWith("legacy:")) {
    return { ok: true as const, note: got.note, revisions: [], diffs: [] }
  }
  const revisions = await listNoteRevisions(uid, noteId)
  const diffs = revisions.slice(0, -1).map((rev, index) => {
    const previous = revisions[index + 1]
    return {
      fromRevision: previous?.revisionNumber ?? rev.revisionNumber,
      toRevision: rev.revisionNumber,
      titleDiff: unifiedNoteDiff(previous?.title || "", rev.title),
      bodyDiff: unifiedNoteDiff(previous?.bodyMarkdown || "", rev.bodyMarkdown),
    }
  })
  return { ok: true as const, note: got.note, revisions, diffs }
}

export async function restoreNoteRevision(
  uid: string,
  input: { noteId: string; revisionNumber: number }
) {
  const existing = await getNoteById(input.noteId)
  if (!owns(existing, uid)) return { ok: false as const, error: "Note not found" }
  const revisions = await listNoteRevisions(uid, input.noteId)
  const target = revisions.find((rev) => rev.revisionNumber === input.revisionNumber)
  if (!target) return { ok: false as const, error: "Revision not found" }
  return updateNote(uid, {
    noteId: input.noteId,
    title: target.title,
    bodyMarkdown: target.bodyMarkdown,
    noteType: target.noteType,
    eventDate: target.eventDate ?? null,
    sourceType: "user",
  })
}

export async function searchNotes(
  uid: string,
  input: { query: string; limit?: number; offset?: number }
) {
  if (!input.query.trim()) return { ok: false as const, error: "query is required" }
  const structured = await listNotes(uid, {
    query: input.query,
    includeArchived: true,
    limit: 100,
    offset: 0,
  })
  const products = await listProductsByUser(uid)
  const q = input.query.trim().toLowerCase()
  const structuredIds = new Set(
    (structured.ok ? structured.notes : [])
      .filter((note) => note.entityType === "product")
      .map((note) => note.entityId)
  )
  const migratedIds = new Set(
    (await listNotesByUser(uid).catch(() => []))
      .filter((note) => note.entityType === "product")
      .map((note) => note.entityId)
  )
  const legacy = products
    .filter((product) => `${product.brand} ${product.name} ${product.notes || ""}`.toLowerCase().includes(q))
    .filter((product) => product.notes?.trim())
    .filter((product) => !product.notesLegacySnapshot && !migratedIds.has(product.id!) && !structuredIds.has(product.id!))
    .map((product) => virtualLegacyNote(uid, product.id!, product.notes || ""))
  const merged = [...(structured.ok ? structured.notes : []), ...legacy]
  const offset = Math.max(input.offset ?? 0, 0)
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 100)
  return {
    ok: true as const,
    total: merged.length,
    offset,
    limit,
    notes: merged.slice(offset, offset + limit),
  }
}

export async function listActivity(uid: string, entityId?: string) {
  const events = await listActivityEventsByUser(uid)
  const filtered = entityId ? events.filter((event) => event.entityId === entityId) : events
  return { ok: true as const, count: filtered.length, events: filtered.slice(0, 100) }
}

export async function assertNoteEntityType(value: unknown): Promise<NoteEntityType | null> {
  return isNoteEntityType(value) ? value : null
}

export async function productsForNotes(uid: string) {
  return listProductsByUser(uid)
}
