import { NextResponse } from "next/server"
import { getUidFromRequest, unauthorized } from "@/lib/server/require-auth"
import { catalogueAudit } from "@/lib/server/catalogue-audit"
import { migrationDryRun } from "@/lib/server/migration-dry-run"

export const runtime = "nodejs"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()
  const { searchParams } = new URL(request.url)
  if (searchParams.get("migration") === "1" || searchParams.get("notes") === "1") {
    return NextResponse.json(await migrationDryRun(uid))
  }
  return NextResponse.json(await catalogueAudit(uid, { dryRun: true }))
}
