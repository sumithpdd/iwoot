export const TAG_SCHEMA_VERSION = 1

export interface UserTag {
  id?: string
  ownerId: string
  schemaVersion: number
  displayName: string
  slug: string
  colour: string
  description?: string
  createdAt?: string
  updatedAt?: string
}

export const TAG_TARGET_TYPES = [
  "product",
  "want_basket",
  "note",
  "research",
  "purchase_group",
  "receipt",
] as const

export type TagTargetType = (typeof TAG_TARGET_TYPES)[number]
