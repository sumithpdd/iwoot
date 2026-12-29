"use client"

import type { UserTag } from "@/lib/types/tag"

export function TagChips({
  tagIds,
  tags,
}: {
  tagIds?: string[]
  tags: UserTag[]
}) {
  const selected = tags.filter((tag) => tag.id && tagIds?.includes(tag.id))
  if (!selected.length) return null
  return (
    <div className="flex flex-wrap gap-1">
      {selected.map((tag) => (
        <span
          key={tag.id}
          className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium text-white"
          style={{ backgroundColor: tag.colour || "#4f46e5" }}
        >
          {tag.displayName}
        </span>
      ))}
    </div>
  )
}
