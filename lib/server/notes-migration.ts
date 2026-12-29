import "server-only"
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
import { extractProjectTagMarkers, splitLegacyNotes } from "@/lib/utils/note-split"
import { markdownPreview } from "@/lib/utils/markdown-preview"
import { tagSlug } from "@/lib/utils/tag-slug"
import { NOTE_SCHEMA_VERSION } from "@/lib/types/note"
import { TAG_SCHEMA_VERSION } from "@/lib/types/tag"
import type { HaveProduct } from "@/lib/types/product"

/**
 * Read-only notes/tags migration preview.
 * Production apply is not exposed on HTTP/MCP; call notesMigrationApply only after backup and approval.
 */
export async function notesMigrationDryRun(uid: string) {
  const [products, notes, tags] = await Promise.all([
    listProductsByUser(uid),
    listNotesByUser(uid).catch(() => []),
    listTagsByUser(uid).catch(() => []),
  ])

  const markerNames = new Set<string>()
  const affected = products
    .filter((product) => product.notes?.trim())
    .map((product) => {
      const parts = splitLegacyNotes(product.notes || "")
      const markers = extractProjectTagMarkers(product.notes || "")
      markers.forEach((name) => markerNames.add(name))
      const alreadyMigrated = Boolean(product.notesLegacySnapshot) ||
        notes.some(
          (note) =>
            note.entityType === "product" &&
            note.entityId === product.id &&
            note.sourceType === "migration"
        )
      return {
        productId: product.id,
        name: `${product.brand} ${product.name}`,
        type: product.type,
        notesLength: product.notes?.length ?? 0,
        alreadyHasSnapshot: Boolean(product.notesLegacySnapshot),
        alreadyMigrated,
        reliableSplit: parts.length > 1 && parts.every((part) => part.reliable || part.eventDateUnknown),
        proposedNotes: parts.map((part) => ({
          title: part.title,
          eventDate: part.eventDate,
          eventDateUnknown: part.eventDateUnknown,
          reliable: part.reliable,
          preview: part.bodyMarkdown.slice(0, 160),
        })),
        projectMarkers: markers,
      }
    })

  const proposedTags = [...markerNames].map((displayName) => {
    const slug = tagSlug(displayName)
    const existing = tags.find((tag) => tag.slug === slug)
    return {
      displayName,
      slug,
      existingTagId: existing?.id ?? null,
      wouldCreate: !existing,
    }
  })

  const sonos = products.filter((product) => /sonos/i.test(`${product.brand} ${product.name}`))
  const missingSonosHints = ["Sub 4", "Era 300"].filter(
    (hint) => !sonos.some((product) => product.name.toLowerCase().includes(hint.toLowerCase()))
  )
  const purchaseGroups = new Map<string, string[]>()
  for (const product of products) {
    if (product.type !== "have") continue
    const groupId = (product as HaveProduct).purchaseGroupId
    if (!groupId) continue
    const list = purchaseGroups.get(groupId) || []
    list.push(`${product.brand} ${product.name}`)
    purchaseGroups.set(groupId, list)
  }

  return {
    ok: true as const,
    dryRun: true,
    backupRequiredBeforeApply: true,
    productionApplyRequiresApproval: true,
    noteCount: notes.length,
    tagCount: tags.length,
    productsWithNotes: affected.length,
    productsAlreadyMigrated: affected.filter((row) => row.alreadyMigrated).length,
    affected,
    proposedTags,
    sonosRecords: sonos.map((product) => ({
      id: product.id,
      type: product.type,
      name: product.name,
      purchaseGroupId: product.type === "have" ? (product as HaveProduct).purchaseGroupId ?? null : null,
      allocatedCost: product.type === "have" ? (product as HaveProduct).allocatedCost ?? null : null,
      serialNumber: product.serialNumber ?? null,
    })),
    missingSonosHints,
    purchaseGroups: [...purchaseGroups.entries()].map(([id, members]) => ({ id, members })),
    backup:
      "Before apply: export Firestore products/notes/tags for this user, keep notesLegacySnapshot equal to the current notes string, and retain a JSON backup of affected product ids.",
    rollback:
      "Restore notesLegacySnapshot onto product.notes, delete migration-sourced notes and auto-created tags that did not exist before apply, and re-import the Firestore backup if needed.",
    apply:
      "Do not apply this migration until the owner reviews this dry run and explicitly approves production writes.",
  }
}

function uniqueIds(ids: string[] | undefined, tagId: string): string[] {
  return [...new Set([...(ids || []), tagId])]
}

/**
 * Idempotent production apply. Snapshots notes exactly, creates structured notes,
 * creates shared project tags once, and assigns tagged products. Does not rewrite
 * product.notes, prices, ownership, serials, or purchase records.
 */
export async function notesMigrationApply(
  uid: string,
  input: { confirmProductionWrite: boolean }
) {
  if (!input.confirmProductionWrite) {
    return {
      ok: false as const,
      error: "confirmProductionWrite is required",
    }
  }

  const preview = await notesMigrationDryRun(uid)
  const products = await listProductsByUser(uid)
  const existingNotes = await listNotesByUser(uid).catch(() => [])
  const existingTags = await listTagsByUser(uid).catch(() => [])

  const tagIdsBySlug = new Map(existingTags.map((tag) => [tag.slug, tag.id!]))
  const createdTags: string[] = []
  for (const proposed of preview.proposedTags) {
    if (tagIdsBySlug.has(proposed.slug)) continue
    const id = await createTagDoc({
      ownerId: uid,
      schemaVersion: TAG_SCHEMA_VERSION,
      displayName: proposed.displayName,
      slug: proposed.slug,
      colour: "#4f46e5",
      description: "Migrated from existing project-tag markers",
    })
    tagIdsBySlug.set(proposed.slug, id)
    createdTags.push(proposed.displayName)
  }

  let snapshotsWritten = 0
  let notesCreated = 0
  let productsTagged = 0

  for (const product of products) {
    if (!product.id) continue
    const notesText = product.notes || ""
    const markers = extractProjectTagMarkers(
      `${notesText}\n${product.researchSummary || ""}`
    )
    const markerTagIds = markers
      .map((name) => tagIdsBySlug.get(tagSlug(name)))
      .filter((id): id is string => Boolean(id))

    const updates: Record<string, unknown> = {}
    if (notesText.trim() && !product.notesLegacySnapshot) {
      updates.notesLegacySnapshot = notesText
      snapshotsWritten += 1
    }

    const already = existingNotes.filter(
      (note) =>
        note.entityType === "product" &&
        note.entityId === product.id &&
        note.sourceType === "migration"
    )
    if (notesText.trim() && already.length === 0) {
      const parts = splitLegacyNotes(notesText)
      for (const part of parts) {
        const noteId = await createNoteDoc({
          ownerId: uid,
          schemaVersion: NOTE_SCHEMA_VERSION,
          title: part.title,
          bodyMarkdown: part.bodyMarkdown,
          entityType: "product",
          entityId: product.id,
          noteType: part.reliable ? "product_research" : "legacy",
          eventDate: part.eventDate,
          eventDateUnknown: part.eventDateUnknown,
          sourceType: "migration",
          sourceLinks: [],
          attachmentIds: [],
          tagIds: markerTagIds,
          revisionNumber: 1,
          pinned: false,
          archived: false,
        })
        await createNoteRevisionDoc({
          ownerId: uid,
          noteId,
          revisionNumber: 1,
          title: part.title,
          bodyMarkdown: part.bodyMarkdown,
          noteType: part.reliable ? "product_research" : "legacy",
          eventDate: part.eventDate,
          createdAt: new Date().toISOString(),
          sourceType: "migration",
        })
        notesCreated += 1
      }
      const latest = parts[parts.length - 1]
      updates.notesPreview = markdownPreview(latest?.bodyMarkdown || notesText)
    }

    if (markerTagIds.length) {
      const nextTagIds = markerTagIds.reduce(
        (ids, tagId) => uniqueIds(ids, tagId),
        product.tagIds || []
      )
      if (nextTagIds.join(",") !== (product.tagIds || []).join(",")) {
        updates.tagIds = nextTagIds
        productsTagged += 1
      }
    }

    if (Object.keys(updates).length) {
      await updateProductDoc(product.id, updates)
    }
  }

  return {
    ok: true as const,
    dryRun: false,
    snapshotsWritten,
    notesCreated,
    createdTags,
    productsTagged,
    keptProductNotes: true,
    missingSonosHints: preview.missingSonosHints,
  }
}
