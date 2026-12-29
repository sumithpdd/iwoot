import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { groceryHistoryForUser } from "@/lib/server/groceries"
import type { GroceryPeriod } from "@/lib/utils/grocery-history"

export const runtime = "nodejs"

const PERIODS: GroceryPeriod[] = [
  "all",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
]

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  const { searchParams } = new URL(request.url)
  const query = searchParams.get("q")?.trim() || undefined
  const categoryRaw = searchParams.get("category")?.trim() || undefined
  const category = categoryRaw && categoryRaw.toLowerCase() !== "all" ? categoryRaw : undefined
  const periodRaw = searchParams.get("period")?.trim() || "all"
  if (!PERIODS.includes(periodRaw as GroceryPeriod)) {
    return badRequest("Invalid period")
  }

  const history = await groceryHistoryForUser(uid, {
    query,
    category,
    period: periodRaw as GroceryPeriod,
  })
  return NextResponse.json(history)
}
