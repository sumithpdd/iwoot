/**
 * Danish/English grocery till names → readable English.
 * Used as a fallback when a receipt line has no stored `nameEn`.
 */

const PHRASES: Record<string, string> = {
  "deli kylling popcorn": "Deli chicken popcorn",
  "grønne bønner 300 g": "Green beans 300 g",
  "princip tomater 200 g": "Princip tomatoes 200 g",
  "øko agurk": "Organic cucumber",
  "øko aubergine": "Organic aubergine",
  "øko avocado 3 pak": "Organic avocado 3-pack",
  "øko banan 4 stk": "Organic bananas 4-pack",
  "øko blåbær 125 g": "Organic blueberries 125 g",
  "øko broccoli 500 g": "Organic broccoli 500 g",
  "øko chili mix 70 g": "Organic chilli mix 70 g",
  "øko gulerødder 800 g": "Organic carrots 800 g",
  "øko kartofler 1 kg": "Organic potatoes 1 kg",
  "øko medjool dadler 800 g": "Organic Medjool dates 800 g",
  "øko orangebæger 200 g": "Organic oranges 200 g",
  "øko rødløg 500 g": "Organic red onions 500 g",
  "øko squash": "Organic courgette",
  "øko kyllingefilet": "Organic chicken fillet",
  "øko laks 300 g": "Organic salmon 300 g",
  "frilandsæg 8 m/l": "Free-range eggs 8 M/L",
  "kk piskefløde 500 ml": "KK whipping cream 500 ml",
  "kk risalamande 150 g": "KK rice pudding 150 g",
  "lurpak smør 200 g": "Lurpak butter 200 g",
  "salling øko græsk yoghurt": "Salling organic Greek yoghurt",
  "øko arla letmælk 1 l": "Organic Arla semi-skimmed milk 1 L",
  "øko arla sødmælk 1 l": "Organic Arla whole milk 1 L",
  "øko revet mozzarella": "Organic grated mozzarella",
  "lambi big køkken": "Lambi kitchen roll",
  cashewnødder: "Cashew nuts",
  mandler: "Almonds",
  "salling mandler": "Salling almonds",
  mælk: "Milk",
  æg: "Eggs",
  smør: "Butter",
  kartofler: "Potatoes",
  "glutenfri pasta": "Gluten-free pasta",
  "blomkål, løs": "Cauliflower, loose",
  "blomkål løs": "Cauliflower, loose",
  "frisk presset 0,5 l": "Freshly pressed juice 500 ml",
  "frisk presset 0.5 l": "Freshly pressed juice 500 ml",
  "hindbær 125 g": "Raspberries 125 g",
  lime: "Limes",
  mango: "Mango",
  "øko clementiner 500g": "Organic clementines 500 g",
  "øko clementiner 500 g": "Organic clementines 500 g",
  toiletbørste: "Toilet brush",
  "sal. valnødder 250g": "Salling walnuts 250 g",
  "sal. valnødder 250 g": "Salling walnuts 250 g",
  "salina groft salt": "Salina coarse salt",
  "libero touch str 6": "Libero Touch nappies size 6",
  valnødder: "Walnuts",
  "salling mandler 200 g": "Salling almonds 200 g",
  "boost aaa 12 pk": "Boost AAA batteries 12-pack",
  nissehue: "Santa hat",
  "dualet outdoor fresh": "Dualet outdoor fresh air freshener",
  "salling æble brik": "Salling apple juice carton",
  "lumocolor whiteboard marker": "Lumocolor whiteboard marker",
  "tesa monteringstape": "Tesa mounting tape",
}

const WORDS: Array<[RegExp, string]> = [
  [/\bøko\b/gi, "organic"],
  [/\bkylling(e)?\b/gi, "chicken"],
  [/\bfilet\b/gi, "fillet"],
  [/\blaks\b/gi, "salmon"],
  [/\bmælk\b/gi, "milk"],
  [/\bletmælk\b/gi, "semi-skimmed milk"],
  [/\bsødmælk\b/gi, "whole milk"],
  [/\bsmør\b/gi, "butter"],
  [/\bæg\b/gi, "eggs"],
  [/\bfløde\b/gi, "cream"],
  [/\btomater\b/gi, "tomatoes"],
  [/\bagurk\b/gi, "cucumber"],
  [/\bgulerødder\b/gi, "carrots"],
  [/\bkartofler\b/gi, "potatoes"],
  [/\bløg\b/gi, "onions"],
  [/\brødløg\b/gi, "red onions"],
  [/\bblåbær\b/gi, "blueberries"],
  [/\bbanan\b/gi, "banana"],
  [/\bdadler\b/gi, "dates"],
  [/\bbønner\b/gi, "beans"],
  [/\bpasta\b/gi, "pasta"],
  [/\bmandler\b/gi, "almonds"],
  [/\bcashewnødder\b/gi, "cashew nuts"],
  [/\bvalnødder\b/gi, "walnuts"],
  [/\bnødder\b/gi, "nuts"],
  [/\bblomkål\b/gi, "cauliflower"],
  [/\bhindbær\b/gi, "raspberries"],
  [/\bclementiner\b/gi, "clementines"],
  [/\btoiletbørste\b/gi, "toilet brush"],
  [/\bgroft\b/gi, "coarse"],
  [/\bkøkken\b/gi, "kitchen"],
  [/\bpk\b/gi, "pack"],
  [/\bstk\b/gi, "pcs"],
]

function normalizeKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ")
}

export function translateGroceryItemName(name: string, nameEn?: string): string {
  const stored = nameEn?.trim()
  if (stored) return stored
  const original = name.trim()
  if (!original) return ""
  const exact = PHRASES[normalizeKey(original)]
  if (exact) return exact

  let translated = original
  for (const [pattern, replacement] of WORDS) {
    translated = translated.replace(pattern, replacement)
  }
  translated = translated.replace(/\s+/g, " ").trim()
  if (translated.toLowerCase() === original.toLowerCase()) return original
  return translated.charAt(0).toUpperCase() + translated.slice(1)
}

export function groceryItemDisplayName(name: string, nameEn?: string): {
  original: string
  english: string | null
} {
  const original = name.trim()
  const english = translateGroceryItemName(original, nameEn)
  if (!english || english.toLowerCase() === original.toLowerCase()) {
    return { original, english: null }
  }
  return { original, english }
}
