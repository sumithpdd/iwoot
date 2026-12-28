"use client"

export default function GroceryThumb({
  src,
  alt,
}: {
  src?: string | null
  alt: string
}) {
  if (!src) {
    return (
      <span
        className="inline-flex h-10 w-10 items-center justify-center rounded border bg-muted text-[10px] text-muted-foreground"
        aria-hidden
      >
        —
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      className="h-10 w-10 rounded border object-cover"
    />
  )
}
