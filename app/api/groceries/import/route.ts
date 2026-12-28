import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { importGroceryReceipt } from "@/lib/server/grocery-import"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  const contentType = request.headers.get("content-type") || ""
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData()
      const file = form.get("file")
      const payloadRaw = form.get("payload")
      const payload =
        typeof payloadRaw === "string" && payloadRaw.trim()
          ? (JSON.parse(payloadRaw) as Record<string, unknown>)
          : {}
      const buffer = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : undefined
      const saved = await importGroceryReceipt(uid, {
        ...(payload as Parameters<typeof importGroceryReceipt>[1]),
        buffer,
        mimeType: file instanceof Blob ? file.type || "image/jpeg" : undefined,
      } as Parameters<typeof importGroceryReceipt>[1] & { buffer?: Buffer })
      if (!saved.ok) return badRequest(saved.error)
      return NextResponse.json(saved)
    }

    let body: Parameters<typeof importGroceryReceipt>[1]
    try {
      body = await request.json()
    } catch {
      return badRequest("Invalid JSON body")
    }
    const saved = await importGroceryReceipt(uid, body)
    if (!saved.ok) return badRequest(saved.error)
    return NextResponse.json(saved)
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Could not import grocery receipt"
    return badRequest(msg)
  }
}
