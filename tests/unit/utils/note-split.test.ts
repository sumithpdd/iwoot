import { describe, expect, it } from "vitest"
import { extractProjectTagMarkers, splitLegacyNotes } from "@/lib/utils/note-split"

describe("splitLegacyNotes", () => {
  it("keeps undated notes as a single legacy entry", () => {
    const parts = splitLegacyNotes("Bought at the airport. Invoice AIR10654.")
    expect(parts).toHaveLength(1)
    expect(parts[0].title).toBe("Legacy note")
    expect(parts[0].eventDateUnknown).toBe(true)
    expect(parts[0].bodyMarkdown).toContain("AIR10654")
  })

  it("splits only when two or more dated headings are reliable", () => {
    const parts = splitLegacyNotes(
      "13 April 2026 — Purchase\nBought Nordic Weave.\n\n28 December 2026 — Restock watch\nOut of stock at £899."
    )
    expect(parts.length).toBeGreaterThanOrEqual(2)
    expect(parts.some((part) => part.eventDate === "2026-04-13")).toBe(true)
    expect(parts.some((part) => part.eventDate === "2026-12-28")).toBe(true)
  })

  it("extracts project tag markers without dropping note text", () => {
    const text =
      "Project tag: HomeEntertainment 2027 upgrade\nSecond Nordic Weave for stereo pairing."
    expect(extractProjectTagMarkers(text)).toEqual(["HomeEntertainment 2027 upgrade"])
    expect(splitLegacyNotes(text)[0].bodyMarkdown).toContain("stereo pairing")
  })
})
