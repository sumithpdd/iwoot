export const NOTE_SCHEMA_VERSION = 1

export const NOTE_TYPES = [
  "general",
  "product_research",
  "price_check",
  "purchase_decision",
  "comparison",
  "receipt",
  "warranty",
  "setup",
  "maintenance",
  "troubleshooting",
  "resale",
  "follow_up",
  "legacy",
] as const

export type NoteType = (typeof NOTE_TYPES)[number]

export const NOTE_ENTITY_TYPES = [
  "product",
  "want_basket",
  "receipt",
  "purchase_group",
  "research",
  "project",
] as const

export type NoteEntityType = (typeof NOTE_ENTITY_TYPES)[number]

export const NOTE_SOURCE_TYPES = [
  "user",
  "chatgpt",
  "mcp",
  "gemini",
  "migration",
  "unknown",
] as const

export type NoteSourceType = (typeof NOTE_SOURCE_TYPES)[number]

export interface StructuredNote {
  id?: string
  ownerId: string
  schemaVersion: number
  title: string
  bodyMarkdown: string
  entityType: NoteEntityType
  entityId: string
  noteType: NoteType
  createdAt?: string
  updatedAt?: string
  /** When the underlying event happened. Unknown stays unset. */
  eventDate?: string | null
  eventDateUnknown?: boolean
  author?: string
  sourceType: NoteSourceType
  sourceLinks?: string[]
  attachmentIds?: string[]
  tagIds?: string[]
  revisionNumber: number
  pinned?: boolean
  archived?: boolean
  archivedAt?: string
}

export interface NoteRevision {
  id?: string
  ownerId: string
  noteId: string
  revisionNumber: number
  title: string
  bodyMarkdown: string
  noteType: NoteType
  eventDate?: string | null
  createdAt: string
  author?: string
  sourceType: NoteSourceType
}

export interface ActivityEvent {
  id?: string
  ownerId: string
  entityType: NoteEntityType | "tag" | "price_watch"
  entityId: string
  action: string
  summary: string
  createdAt: string
  sourceType: NoteSourceType
  before?: Record<string, unknown>
  after?: Record<string, unknown>
}
