import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeWantProduct, OTHER_UID, TEST_UID } from "@/tests/fixtures/products"
import type { StructuredNote } from "@/lib/types/note"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/server/repositories/notes.repository", () => ({
  listNotesByUser: vi.fn(),
  getNoteById: vi.fn(),
  createNoteDoc: vi.fn(),
  updateNoteDoc: vi.fn(),
  listNoteRevisions: vi.fn(),
  createNoteRevisionDoc: vi.fn(),
  createActivityEventDoc: vi.fn(),
  listActivityEventsByUser: vi.fn(),
}))
vi.mock("@/lib/server/repositories/products.repository", () => ({
  getProductById: vi.fn(),
  listProductsByUser: vi.fn(),
  updateProductDoc: vi.fn(),
}))

import {
  createNoteDoc,
  createNoteRevisionDoc,
  getNoteById,
  listNoteRevisions,
  listNotesByUser,
  updateNoteDoc,
} from "@/lib/server/repositories/notes.repository"
import { getProductById, updateProductDoc } from "@/lib/server/repositories/products.repository"
import {
  createNote,
  getNote,
  listNotes,
  restoreNoteRevision,
  updateNote,
} from "@/lib/server/resale/notes"

const product = makeWantProduct({ id: "a5-want", name: "A5", brand: "Bang & Olufsen" })

const note: StructuredNote = {
  id: "n1",
  ownerId: TEST_UID,
  schemaVersion: 1,
  title: "Restock",
  bodyMarkdown: "Out of stock",
  entityType: "product",
  entityId: "a5-want",
  noteType: "follow_up",
  sourceType: "user",
  revisionNumber: 1,
}

describe("structured notes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getProductById).mockResolvedValue(product)
    vi.mocked(createNoteDoc).mockResolvedValue("n1")
    vi.mocked(getNoteById).mockResolvedValue(note)
    vi.mocked(listNotesByUser).mockResolvedValue([note])
    vi.mocked(createNoteRevisionDoc).mockResolvedValue("r1")
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)
    vi.mocked(updateNoteDoc).mockResolvedValue(undefined)
  })

  it("creates a note for the signed-in owner", async () => {
    const result = await createNote(TEST_UID, {
      title: "Restock",
      bodyMarkdown: "Out of stock",
      entityType: "product",
      entityId: "a5-want",
      noteType: "follow_up",
      sourceType: "mcp",
    })
    expect(result.ok).toBe(true)
    expect(createNoteDoc).toHaveBeenCalledWith(
      expect.objectContaining({ ownerId: TEST_UID, entityId: "a5-want" })
    )
  })

  it("refuses to read another user's note", async () => {
    vi.mocked(getNoteById).mockResolvedValue({ ...note, ownerId: OTHER_UID })
    await expect(getNote(TEST_UID, "n1")).resolves.toEqual({
      ok: false,
      error: "Note not found",
    })
  })

  it("snapshots a revision before editing", async () => {
    vi.mocked(getNoteById)
      .mockResolvedValueOnce(note)
      .mockResolvedValueOnce({ ...note, bodyMarkdown: "Still out of stock", revisionNumber: 2 })
    const result = await updateNote(TEST_UID, {
      noteId: "n1",
      bodyMarkdown: "Still out of stock",
    })
    expect(result.ok).toBe(true)
    expect(createNoteRevisionDoc).toHaveBeenCalled()
    expect(updateNoteDoc).toHaveBeenCalledWith(
      "n1",
      expect.objectContaining({ revisionNumber: 2 })
    )
  })

  it("restores an earlier revision without dropping history", async () => {
    vi.mocked(listNoteRevisions).mockResolvedValue([
      {
        noteId: "n1",
        ownerId: TEST_UID,
        revisionNumber: 2,
        title: note.title,
        bodyMarkdown: "new",
        noteType: note.noteType,
        createdAt: "2026-12-28T12:00:00.000Z",
        sourceType: "user",
      },
      {
        noteId: "n1",
        ownerId: TEST_UID,
        revisionNumber: 1,
        title: note.title,
        bodyMarkdown: "Out of stock",
        noteType: note.noteType,
        createdAt: "2026-12-28T11:00:00.000Z",
        sourceType: "user",
      },
    ])
    vi.mocked(getNoteById).mockResolvedValue({ ...note, revisionNumber: 2, bodyMarkdown: "new" })
    const result = await restoreNoteRevision(TEST_UID, {
      noteId: "n1",
      revisionNumber: 1,
    })
    expect(result.ok).toBe(true)
    expect(updateNoteDoc).toHaveBeenCalled()
  })

  it("does not reattach a virtual legacy note after migration", async () => {
    vi.mocked(listNotesByUser).mockResolvedValue([
      { ...note, noteType: "product_research", sourceType: "migration" },
    ])
    vi.mocked(getProductById).mockResolvedValue({
      ...product,
      notes: "Legacy wall of text",
      notesLegacySnapshot: "Legacy wall of text",
    })
    const result = await listNotes(TEST_UID, {
      entityType: "product",
      entityId: "a5-want",
    })
    expect(result.notes).toHaveLength(1)
    expect(result.notes[0]?.id).toBe("n1")
  })
})
