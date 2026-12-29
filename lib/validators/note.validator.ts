import {
  NOTE_ENTITY_TYPES,
  NOTE_SOURCE_TYPES,
  NOTE_TYPES,
  type NoteEntityType,
  type NoteSourceType,
  type NoteType,
} from "@/lib/types/note"

export function isNoteType(value: unknown): value is NoteType {
  return typeof value === "string" && (NOTE_TYPES as readonly string[]).includes(value)
}

export function isNoteEntityType(value: unknown): value is NoteEntityType {
  return typeof value === "string" && (NOTE_ENTITY_TYPES as readonly string[]).includes(value)
}

export function isNoteSourceType(value: unknown): value is NoteSourceType {
  return typeof value === "string" && (NOTE_SOURCE_TYPES as readonly string[]).includes(value)
}

export function validateNoteInput(input: {
  title?: unknown
  bodyMarkdown?: unknown
  entityType?: unknown
  entityId?: unknown
  noteType?: unknown
}): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  if (typeof input.title !== "string" || !input.title.trim()) errors.push("title is required")
  if (typeof input.bodyMarkdown !== "string" || !input.bodyMarkdown.trim()) {
    errors.push("bodyMarkdown is required")
  }
  if (!isNoteEntityType(input.entityType)) errors.push("entityType is invalid")
  if (typeof input.entityId !== "string" || !input.entityId.trim()) {
    errors.push("entityId is required")
  }
  if (input.noteType !== undefined && !isNoteType(input.noteType)) {
    errors.push("noteType is invalid")
  }
  return { valid: errors.length === 0, errors }
}
