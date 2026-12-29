export interface SplitNotePart {
  title: string
  bodyMarkdown: string
  eventDate: string | null
  eventDateUnknown: boolean
  reliable: boolean
}

const MONTHS: Record<string, string> = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sept: "09",
  sep: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12",
}

const HEADING =
  /^(?:#{1,3}\s*)?(?:(\d{1,2})\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(20\d{2})|(20\d{2})-(\d{2})-(\d{2}))\b(?:\s*[—:-]\s*(.+))?/i

function isoFromMatch(match: RegExpMatchArray): string | null {
  if (match[4] && match[5] && match[6]) {
    return `${match[4]}-${match[5]}-${match[6]}`
  }
  const day = match[1]?.padStart(2, "0")
  const month = MONTHS[(match[2] || "").toLowerCase()]
  const year = match[3]
  if (!day || !month || !year) return null
  return `${year}-${month}-${day}`
}

export function splitLegacyNotes(notes: string): SplitNotePart[] {
  const text = notes.replace(/\r\n/g, "\n").trim()
  if (!text) return []
  const lines = text.split("\n")
  const starts: Array<{ index: number; date: string; title: string }> = []
  lines.forEach((line, index) => {
    const match = line.trim().match(HEADING)
    if (!match) return
    const date = isoFromMatch(match)
    if (!date) return
    starts.push({
      index,
      date,
      title: (match[7] || line.replace(/^#+\s*/, "")).trim().slice(0, 120),
    })
  })

  if (starts.length < 2) {
    return [
      {
        title: "Legacy note",
        bodyMarkdown: text,
        eventDate: starts[0]?.date ?? null,
        eventDateUnknown: !starts[0]?.date,
        reliable: false,
      },
    ]
  }

  const parts: SplitNotePart[] = []
  if (starts[0].index > 0) {
    const preamble = lines.slice(0, starts[0].index).join("\n").trim()
    if (preamble) {
      parts.push({
        title: "Legacy note",
        bodyMarkdown: preamble,
        eventDate: null,
        eventDateUnknown: true,
        reliable: false,
      })
    }
  }
  starts.forEach((start, i) => {
    const end = starts[i + 1]?.index ?? lines.length
    const body = lines.slice(start.index, end).join("\n").trim()
    if (!body) return
    parts.push({
      title: start.title || `Note ${start.date}`,
      bodyMarkdown: body,
      eventDate: start.date,
      eventDateUnknown: false,
      reliable: true,
    })
  })
  return parts
}

export function extractProjectTagMarkers(text: string): string[] {
  const matches = [
    ...text.matchAll(/project tag:\s*([^\n#]+)/gi),
  ]
  return [
    ...new Set(
      matches
        .map((match) => match[1].trim().replace(/[.:;]+$/, ""))
        .filter(Boolean)
    ),
  ]
}
