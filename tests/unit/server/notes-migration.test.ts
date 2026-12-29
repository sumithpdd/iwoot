import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeHaveProduct, makeWantProduct, TEST_UID } from "@/tests/fixtures/products"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/server/repositories/products.repository", () => ({
  listProductsByUser: vi.fn(),
  updateProductDoc: vi.fn(),
}))
vi.mock("@/lib/server/repositories/notes.repository", () => ({
  listNotesByUser: vi.fn(),
  createNoteDoc: vi.fn(),
  createNoteRevisionDoc: vi.fn(),
}))
vi.mock("@/lib/server/repositories/tags.repository", () => ({
  listTagsByUser: vi.fn(),
  createTagDoc: vi.fn(),
}))

import {
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import {
  createNoteDoc,
  createNoteRevisionDoc,
  listNotesByUser,
} from "@/lib/server/repositories/notes.repository"
import { createTagDoc, listTagsByUser } from "@/lib/server/repositories/tags.repository"
import { notesMigrationApply, notesMigrationDryRun } from "@/lib/server/notes-migration"

describe("notesMigrationDryRun", () => {
  beforeEach(() => {
    vi.mocked(listNotesByUser).mockResolvedValue([])
    vi.mocked(listTagsByUser).mockResolvedValue([])
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeWantProduct({
        id: "a5b",
        name: "Beosound A5",
        brand: "Bang & Olufsen",
        notes:
          "Project tag: HomeEntertainment 2027 upgrade\nSecond Nordic Weave. Out of stock.",
      }),
      makeHaveProduct({
        id: "arc",
        name: "Arc",
        brand: "Sonos",
        notes: "Owned Arc",
      }),
    ])
  })

  it("is a dry run and does not invent missing Sonos units", async () => {
    const first = await notesMigrationDryRun(TEST_UID)
    const second = await notesMigrationDryRun(TEST_UID)
    expect(first.dryRun).toBe(true)
    expect(first.productionApplyRequiresApproval).toBe(true)
    expect(first.missingSonosHints).toEqual(["Sub 4", "Era 300"])
    expect(first.proposedTags[0]?.displayName).toBe("HomeEntertainment 2027 upgrade")
    expect(second.affected).toEqual(first.affected)
    expect(first.affected[0]?.proposedNotes[0]?.preview).toContain("Nordic Weave")
  })

  it("applies snapshots, notes, and one shared tag, then stays idempotent", async () => {
    vi.mocked(updateProductDoc).mockResolvedValue(undefined)
    vi.mocked(createNoteDoc).mockResolvedValue("note-1")
    vi.mocked(createNoteRevisionDoc).mockResolvedValue("rev-1")
    vi.mocked(createTagDoc).mockResolvedValue("tag-he")

    const first = await notesMigrationApply(TEST_UID, { confirmProductionWrite: true })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    expect(first.keptProductNotes).toBe(true)
    expect(first.createdTags).toEqual(["HomeEntertainment 2027 upgrade"])
    expect(vi.mocked(updateProductDoc).mock.calls[0]?.[1]).toMatchObject({
      notesLegacySnapshot:
        "Project tag: HomeEntertainment 2027 upgrade\nSecond Nordic Weave. Out of stock.",
    })
    expect(vi.mocked(createTagDoc)).toHaveBeenCalledTimes(1)

    vi.mocked(listNotesByUser).mockResolvedValue([
      {
        id: "note-1",
        ownerId: TEST_UID,
        schemaVersion: 1,
        title: "Legacy note",
        bodyMarkdown:
          "Project tag: HomeEntertainment 2027 upgrade\nSecond Nordic Weave. Out of stock.",
        entityType: "product",
        entityId: "a5b",
        noteType: "legacy",
        sourceType: "migration",
        revisionNumber: 1,
      },
      {
        id: "note-2",
        ownerId: TEST_UID,
        schemaVersion: 1,
        title: "Legacy note",
        bodyMarkdown: "Owned Arc",
        entityType: "product",
        entityId: "arc",
        noteType: "legacy",
        sourceType: "migration",
        revisionNumber: 1,
      },
    ])
    vi.mocked(listTagsByUser).mockResolvedValue([
      {
        id: "tag-he",
        ownerId: TEST_UID,
        schemaVersion: 1,
        displayName: "HomeEntertainment 2027 upgrade",
        slug: "homeentertainment-2027-upgrade",
        colour: "#4f46e5",
      },
    ])
    vi.mocked(listProductsByUser).mockResolvedValue([
      makeWantProduct({
        id: "a5b",
        name: "Beosound A5",
        brand: "Bang & Olufsen",
        notes:
          "Project tag: HomeEntertainment 2027 upgrade\nSecond Nordic Weave. Out of stock.",
        notesLegacySnapshot:
          "Project tag: HomeEntertainment 2027 upgrade\nSecond Nordic Weave. Out of stock.",
        tagIds: ["tag-he"],
      }),
      makeHaveProduct({
        id: "arc",
        name: "Arc",
        brand: "Sonos",
        notes: "Owned Arc",
        notesLegacySnapshot: "Owned Arc",
      }),
    ])
    vi.mocked(createNoteDoc).mockClear()
    vi.mocked(createTagDoc).mockClear()
    vi.mocked(updateProductDoc).mockClear()

    const second = await notesMigrationApply(TEST_UID, { confirmProductionWrite: true })
    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.notesCreated).toBe(0)
    expect(second.createdTags).toEqual([])
    expect(second.snapshotsWritten).toBe(0)
    expect(vi.mocked(createNoteDoc)).not.toHaveBeenCalled()
    expect(vi.mocked(createTagDoc)).not.toHaveBeenCalled()
  })
})
