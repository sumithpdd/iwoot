/** Grocery image discovery queries and unconfirmed-packaging rules. */

export interface GroceryImageQuery {
  commonsUrl?: string
  searchTerms: string
  brand?: string
  unconfirmedPackaging: boolean
  preferOpenFacts: boolean
}

function commonsThumbUrl(commonsPath: string): string {
  const filename = decodeURIComponent(commonsPath.split("/").pop() || "")
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}?width=960`
}

const RULES: Array<{
  needles: string[]
  searchTerms: string
  commonsPath: string
  preferOpenFacts?: boolean
}> = [
  { needles: ["valnød", "valnod", "walnut"], searchTerms: "walnuts", commonsPath: "/b/b2/Walnuts_-_whole_and_open_with_halved_kernel.jpg" },
  { needles: ["mandel", "almond"], searchTerms: "almonds", commonsPath: "/c/c0/Almonds.jpg" },
  { needles: ["cashew"], searchTerms: "cashew nuts", commonsPath: "/8/87/Cashews.jpg" },
  { needles: ["blomkål", "blomkal", "cauliflower"], searchTerms: "cauliflower", commonsPath: "/2/2f/Chou-fleur_02.jpg" },
  { needles: ["hindbær", "hindbaer", "raspberr"], searchTerms: "raspberries", commonsPath: "/a/a2/Raspberries_%28Rubus_Idaeus%29.jpg" },
  { needles: ["lime"], searchTerms: "lime fruit", commonsPath: "/6/68/Lime-Whole-Split.jpg" },
  { needles: ["mango"], searchTerms: "mango", commonsPath: "/7/74/Mangos_-_single_and_halved.jpg" },
  { needles: ["clementin"], searchTerms: "clementines", commonsPath: "/4/41/Clementines.jpg" },
  { needles: ["æble", "aeble", "apple juice", "apple"], searchTerms: "apple juice", commonsPath: "/c/c2/Apple_juice.jpg", preferOpenFacts: true },
  { needles: ["frisk presset", "freshly pressed", "juice"], searchTerms: "fresh juice", commonsPath: "/6/6e/Fresh_juice.jpg" },
  { needles: ["sødmælk", "sodmaelk", "whole milk"], searchTerms: "whole milk", commonsPath: "/0/0e/Milk_glass.jpg", preferOpenFacts: true },
  { needles: ["letmælk", "letmaelk", "semi-skimmed"], searchTerms: "semi-skimmed milk", commonsPath: "/0/0e/Milk_glass.jpg", preferOpenFacts: true },
  { needles: ["mælk", "maelk", "milk"], searchTerms: "milk", commonsPath: "/0/0e/Milk_glass.jpg", preferOpenFacts: true },
  { needles: ["toiletbørste", "toiletborste", "toilet brush"], searchTerms: "toilet brush", commonsPath: "/5/58/Klobuersten_%28fcm%29.jpg" },
  { needles: ["glutenfri pasta", "gluten-free pasta", "pasta"], searchTerms: "pasta", commonsPath: "/d/d4/Pasta.jpg" },
  { needles: ["salina", "salt"], searchTerms: "coarse salt", commonsPath: "/7/78/Salt_shaker_on_white_background.jpg", preferOpenFacts: true },
  { needles: ["libero", "nappy", "nappies", "diaper"], searchTerms: "nappies", commonsPath: "/d/d8/Disposablediaper.JPG" },
  { needles: ["dualet", "air freshener"], searchTerms: "air freshener", commonsPath: "/f/ff/Air_freshener.jpg" },
  { needles: ["tertre", "wine"], searchTerms: "wine", commonsPath: "/a/af/Red_and_white_wine_in_glass.jpg" },
  { needles: ["lumocolor", "marker"], searchTerms: "whiteboard marker", commonsPath: "/e/e9/Whiteboard_marker.jpg" },
  { needles: ["tesa", "tape"], searchTerms: "adhesive tape", commonsPath: "/5/5a/Duct_tape.jpg", preferOpenFacts: true },
  { needles: ["popcorn"], searchTerms: "chicken nuggets", commonsPath: "/d/d5/Chicken_nuggets.jpg" },
  { needles: ["bønner", "bonner", "green beans"], searchTerms: "green beans", commonsPath: "/6/6d/Green_beans.jpg" },
  { needles: ["kiwi"], searchTerms: "kiwifruit", commonsPath: "/d/d3/Kiwi_aka.jpg" },
  { needles: ["tomat", "tomato"], searchTerms: "tomatoes", commonsPath: "/8/89/Tomato_je.jpg", preferOpenFacts: true },
  { needles: ["agurk", "cucumber"], searchTerms: "cucumber", commonsPath: "/9/96/ARS_cucumber.jpg" },
  { needles: ["aubergine", "eggplant"], searchTerms: "aubergine", commonsPath: "/7/76/Solanum_melongena_24_08_2012_%281%29.JPG" },
  { needles: ["avocado"], searchTerms: "avocado", commonsPath: "/f/f2/Persea_americana_fruit_2.JPG" },
  { needles: ["banan", "banana"], searchTerms: "bananas", commonsPath: "/8/8a/Banana-Single.jpg" },
  { needles: ["blåbær", "blabaer", "blueberr"], searchTerms: "blueberries", commonsPath: "/1/15/Blueberries.jpg" },
  { needles: ["broccoli"], searchTerms: "broccoli", commonsPath: "/0/03/Broccoli_and_cross_section_edit.jpg" },
  { needles: ["chili", "chilli"], searchTerms: "chilli pepper", commonsPath: "/9/95/Chili_pepper.jpg" },
  { needles: ["gulerod", "carrot"], searchTerms: "carrots", commonsPath: "/a/a2/Vegetable-Carrot-Bundle-wStalks.jpg" },
  { needles: ["kartoffel", "potato"], searchTerms: "potatoes", commonsPath: "/a/ab/Patates.jpg" },
  { needles: ["dadler", "medjool", "date"], searchTerms: "medjool dates", commonsPath: "/6/61/Dates.jpg" },
  { needles: ["orange"], searchTerms: "oranges", commonsPath: "/4/43/Ambersweet_oranges.jpg" },
  { needles: ["rødløg", "rodlog", "red onion"], searchTerms: "red onion", commonsPath: "/0/07/Red_onion.jpg" },
  { needles: ["løg", "log", "onion"], searchTerms: "onion", commonsPath: "/0/07/Red_onion.jpg" },
  { needles: ["squash", "courgette", "zucchini"], searchTerms: "courgette", commonsPath: "/9/92/CSA-Striped-Zucchini.jpg" },
  { needles: ["kyllingefilet", "chicken fillet", "chicken"], searchTerms: "chicken fillet", commonsPath: "/d/d1/Raw_chicken.jpg" },
  { needles: ["laks", "salmon"], searchTerms: "salmon", commonsPath: "/7/72/Salmon.jpg" },
  { needles: ["æg", "aeg", "egg"], searchTerms: "eggs", commonsPath: "/5/5e/Chicken_egg_2009-06-04.jpg" },
  { needles: ["piskefløde", "piskeflode", "cream"], searchTerms: "whipping cream", commonsPath: "/0/01/Cream.jpg", preferOpenFacts: true },
  { needles: ["risalamande", "rice pudding"], searchTerms: "rice pudding", commonsPath: "/1/19/Risalamande.jpg", preferOpenFacts: true },
  { needles: ["lurpak", "smør", "smor", "butter"], searchTerms: "butter", commonsPath: "/e/e2/Butter_at_the_Borough_Market.jpg", preferOpenFacts: true },
  { needles: ["yoghurt", "yogurt"], searchTerms: "greek yoghurt", commonsPath: "/0/05/Yogurt.jpg", preferOpenFacts: true },
  { needles: ["mozzarella"], searchTerms: "mozzarella", commonsPath: "/5/57/Mozzarella_di_bufala3.jpg", preferOpenFacts: true },
  { needles: ["lambi", "køkken", "kokken", "kitchen roll", "paper towel"], searchTerms: "kitchen roll", commonsPath: "/5/54/Paper_towel.jpg", preferOpenFacts: true },
  { needles: ["pesto"], searchTerms: "pesto", commonsPath: "/c/cf/Pesto.jpg", preferOpenFacts: true },
  { needles: ["boost", "aaa", "batter"], searchTerms: "AAA batteries", commonsPath: "/3/3b/Batteries.jpg", preferOpenFacts: true },
  { needles: ["nissehue", "santa hat"], searchTerms: "santa hat", commonsPath: "/8/83/Santa_Hat.jpg" },
]

function fold(value: string): string {
  return value.trim().toLowerCase()
}

export function groceryPackagingUnconfirmed(input: {
  name?: string
  nameEn?: string
  brand?: string
}): boolean {
  const hay = fold(`${input.name || ""} ${input.nameEn || ""} ${input.brand || ""}`)
  if (hay.includes("frisk presset") || hay.includes("freshly pressed")) return true
  if ((hay.includes("glutenfri") || hay.includes("gluten-free")) && !input.brand) return true
  if (hay.includes("libero")) return true
  return false
}

export function groceryImageQuery(input: {
  name?: string
  nameEn?: string
  brand?: string
}): GroceryImageQuery {
  const hay = fold(`${input.name || ""} ${input.nameEn || ""} ${input.brand || ""}`)
  const unconfirmedPackaging = groceryPackagingUnconfirmed(input)
  const rule = RULES.find((candidate) =>
    candidate.needles.some((needle) => hay.includes(needle))
  )
  return {
    commonsUrl: rule ? commonsThumbUrl(rule.commonsPath) : undefined,
    searchTerms: rule?.searchTerms || input.nameEn || input.name || "",
    brand: input.brand,
    unconfirmedPackaging,
    preferOpenFacts: Boolean(rule?.preferOpenFacts && input.brand && !unconfirmedPackaging),
  }
}

export function scoreOpenFactsProduct(
  product: {
    product_name?: string
    brands?: string
    quantity?: string
    countries?: string
    image_front_url?: string
    image_url?: string
  },
  query: { searchTerms: string; brand?: string; packSize?: number }
): number {
  const image = product.image_front_url || product.image_url
  if (!image) return 0
  const hay = fold(`${product.product_name || ""} ${product.brands || ""} ${product.quantity || ""}`)
  let score = 1
  if (query.brand && hay.includes(fold(query.brand))) score += 3
  for (const token of fold(query.searchTerms).split(/\s+/).filter((part) => part.length > 2)) {
    if (hay.includes(token)) score += 1
  }
  if (query.packSize && hay.includes(String(query.packSize))) score += 2
  if (fold(product.countries || "").includes("denmark")) score += 1
  return score
}
