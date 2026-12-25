import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { readUserSettings, saveUserSettings } from "@/lib/server/groceries"
import { validateUserSettingsUpdate } from "@/lib/validators/user-settings.validator"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const settings = await readUserSettings(uid)
  return NextResponse.json(settings)
}

export async function PATCH(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }

  const validation = validateUserSettingsUpdate(body)
  if (!validation.valid) {
    return badRequest(validation.errors.join(", "))
  }
  if (typeof body.homeCurrency !== "string") {
    return badRequest("homeCurrency is required")
  }

  const settings = await saveUserSettings(uid, body.homeCurrency)
  return NextResponse.json(settings)
}
