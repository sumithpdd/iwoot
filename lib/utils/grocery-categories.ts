export const GROCERY_CATEGORIES = [
  "milk",
  "dairy",
  "eggs",
  "bread",
  "fruit",
  "vegetables",
  "meat",
  "fish",
  "drinks",
  "snacks",
  "pantry",
  "frozen",
  "household",
  "personal_care",
  "electronics",
  "other",
] as const

export type GroceryCategory = (typeof GROCERY_CATEGORIES)[number]

const CATEGORY_ALIASES: Record<string, GroceryCategory> = {
  milk: "milk",
  maelk: "milk",
  mælk: "milk",
  letmaelk: "milk",
  letmælk: "milk",
  sodmaelk: "milk",
  sødmælk: "milk",
  dairy: "dairy",
  cheese: "dairy",
  yogurt: "dairy",
  yoghurt: "dairy",
  butter: "dairy",
  cream: "dairy",
  eggs: "eggs",
  egg: "eggs",
  æg: "eggs",
  bread: "bread",
  fruit: "fruit",
  banana: "fruit",
  kiwi: "fruit",
  berries: "fruit",
  vegetables: "vegetables",
  veg: "vegetables",
  tomato: "vegetables",
  potatoes: "vegetables",
  meat: "meat",
  chicken: "meat",
  fish: "fish",
  salmon: "fish",
  drinks: "drinks",
  drink: "drinks",
  juice: "drinks",
  wine: "drinks",
  snacks: "snacks",
  nuts: "snacks",
  pantry: "pantry",
  pasta: "pantry",
  frozen: "frozen",
  household: "household",
  cleaning: "household",
  personal_care: "personal_care",
  electronics: "electronics",
  other: "other",
}

export function isGroceryCategory(value: unknown): value is GroceryCategory {
  return (
    typeof value === "string" &&
    (GROCERY_CATEGORIES as readonly string[]).includes(value)
  )
}

export function normalizeGroceryCategory(
  value: unknown,
  fallback: GroceryCategory = "other"
): GroceryCategory {
  if (typeof value !== "string" || !value.trim()) return fallback
  const key = value.trim().toLowerCase().replace(/\s+/g, "_")
  if (isGroceryCategory(key)) return key
  return CATEGORY_ALIASES[key] ?? fallback
}

const SEARCH_STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "i",
  "me",
  "my",
  "did",
  "do",
  "does",
  "buy",
  "bought",
  "purchase",
  "purchased",
  "on",
  "at",
  "in",
  "of",
  "for",
  "to",
  "and",
  "or",
  "last",
  "this",
  "week",
  "month",
  "trip",
  "grocery",
  "groceries",
  "shopping",
  "what",
  "when",
  "where",
  "how",
  "much",
  "was",
  "were",
  "is",
  "are",
  "price",
  "cost",
  "pay",
  "paid",
  "show",
  "find",
  "from",
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
  "jan",
  "feb",
  "mar",
  "apr",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "oct",
  "nov",
  "dec",
])

const SYNONYM_GROUPS: string[][] = [
  ["milk", "mælk", "maelk", "letmælk", "letmaelk", "sødmælk", "sodmaelk"],
  ["bread"],
  ["almonds", "almond", "mandler", "mandel"],
  ["cashew", "cashews", "cashew nuts", "cashewnødder", "cashewnodder"],
  ["walnuts", "walnut", "valnødder", "valnodder"],
  ["nuts", "nut", "nødder", "nodder"],
  ["cauliflower", "blomkål", "blomkal"],
  ["raspberries", "raspberry", "hindbær", "hindbaer"],
  ["lime", "limes"],
  ["mango"],
  ["clementines", "clementine", "clementiner"],
  ["juice", "frisk presset", "freshly pressed"],
  ["salt", "groft salt", "coarse salt"],
  ["nappies", "nappy", "diapers", "bleer", "libero"],
  ["toilet brush", "toiletbørste", "toiletborste"],
  ["pasta", "glutenfri pasta", "gluten-free pasta"],
  ["butter", "smør", "smor"],
  ["eggs", "egg", "æg", "aeg"],
  ["potatoes", "potato", "kartofler", "kartoffel"],
  ["cheese", "ost"],
  ["yoghurt", "yogurt"],
  ["føtex", "fotex", "foetex"],
]

const MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
}

export interface GroceryQueryDate {
  year?: number
  month: number
  day: number
}

export function parseGroceryQueryDate(query: string): GroceryQueryDate | null {
  const iso = query.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/)
  if (iso) {
    return { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) }
  }
  const dmy = query.match(/\b(\d{1,2})[./-](\d{1,2})(?:[./-](20\d{2}))?\b/)
  if (dmy) {
    return {
      day: Number(dmy[1]),
      month: Number(dmy[2]),
      year: dmy[3] ? Number(dmy[3]) : undefined,
    }
  }
  const named = query
    .toLowerCase()
    .match(
      /\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:\s+(20\d{2}))?\b/
    )
  if (named) {
    return {
      day: Number(named[1]),
      month: MONTHS[named[2]],
      year: named[3] ? Number(named[3]) : undefined,
    }
  }
  const namedFirst = query
    .toLowerCase()
    .match(
      /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/
    )
  if (namedFirst) {
    return {
      month: MONTHS[namedFirst[1]],
      day: Number(namedFirst[2]),
      year: namedFirst[3] ? Number(namedFirst[3]) : undefined,
    }
  }
  return null
}

export function receiptDateMatchesQuery(
  receiptDate: string,
  parsed: GroceryQueryDate
): boolean {
  const d = new Date(receiptDate)
  if (Number.isNaN(d.getTime())) return false
  if (d.getUTCDate() !== parsed.day || d.getUTCMonth() + 1 !== parsed.month) {
    return false
  }
  if (parsed.year && d.getUTCFullYear() !== parsed.year) return false
  return true
}

export function tokenizeGroceryQuery(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9æøåäöüß]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !SEARCH_STOPWORDS.has(t) && !/^\d+$/.test(t))
}

export function grocerySearchNeedles(query: string): string[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const tokens = tokenizeGroceryQuery(q)
  const needles = new Set<string>(tokens.length ? tokens : [q])
  needles.add(q)

  const needleTokens = new Set(
    [...needles].flatMap((needle) => needle.split(/\s+/).filter(Boolean))
  )
  for (const group of SYNONYM_GROUPS) {
    const hit = group.some((alias) => {
      if (needles.has(alias) || needleTokens.has(alias)) return true
      if (alias.includes(" ")) {
        return [...needles].some((needle) => needle.includes(alias))
      }
      return false
    })
    if (hit) {
      for (const alias of group) needles.add(alias)
    }
  }

  const nutOnly =
    tokens.length === 1 &&
    (tokens[0] === "nuts" || tokens[0] === "nut" || tokens[0] === "nødder" || tokens[0] === "nodder")
  if (nutOnly) {
    needles.add("almonds")
    needles.add("mandler")
    needles.add("cashew")
    needles.add("cashewnødder")
    needles.add("cashewnodder")
    needles.add("walnuts")
    needles.add("valnødder")
    needles.add("valnodder")
  }

  return [...needles]
}

export function categoryLabel(category: string): string {
  return category.replace(/_/g, " ")
}
