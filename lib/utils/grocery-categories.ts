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

export function grocerySearchNeedles(query: string): string[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const needles = new Set<string>([q])
  if (q.includes("milk") || q.includes("mælk") || q.includes("maelk")) {
    needles.add("milk")
    needles.add("mælk")
    needles.add("maelk")
    needles.add("letmælk")
    needles.add("sødmælk")
    needles.add("arla")
  }
  if (q.includes("bread")) needles.add("bread")
  return [...needles]
}

export function categoryLabel(category: string): string {
  return category.replace(/_/g, " ")
}
