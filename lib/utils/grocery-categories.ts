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
])

const SYNONYM_GROUPS: string[][] = [
  ["milk", "mælk", "maelk", "letmælk", "letmaelk", "sødmælk", "sodmaelk"],
  ["bread"],
  ["almonds", "almond", "mandler", "mandel"],
  ["cashew", "cashews", "cashew nuts", "cashewnødder", "cashewnodder"],
  ["nuts", "nut", "nødder", "nodder"],
  ["butter", "smør", "smor"],
  ["eggs", "egg", "æg", "aeg"],
  ["potatoes", "potato", "kartofler", "kartoffel"],
  ["cheese", "ost"],
  ["yoghurt", "yogurt"],
]

function tokenizeGroceryQuery(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9æøåäöüß]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !SEARCH_STOPWORDS.has(t))
}

export function grocerySearchNeedles(query: string): string[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const tokens = tokenizeGroceryQuery(q)
  const needles = new Set<string>(tokens.length ? tokens : [q])
  needles.add(q)

  for (const group of SYNONYM_GROUPS) {
    const hit = [...needles].some((needle) =>
      group.some(
        (alias) =>
          needle === alias ||
          needle.includes(alias) ||
          alias.includes(needle)
      )
    )
    if (hit) {
      for (const alias of group) needles.add(alias)
    }
  }

  if ([...needles].some((n) => n === "nuts" || n === "nødder" || n === "nodder")) {
    needles.add("almonds")
    needles.add("mandler")
    needles.add("cashew")
    needles.add("cashewnødder")
    needles.add("cashewnodder")
  }

  return [...needles]
}

export function categoryLabel(category: string): string {
  return category.replace(/_/g, " ")
}
