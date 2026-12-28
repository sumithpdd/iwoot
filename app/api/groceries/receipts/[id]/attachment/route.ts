import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { uploadReceiptAttachment } from "@/lib/server/grocery-import"

export const runtime = "nodejs"
export const maxDuration = 60

type Ctx = { params: { id: string } }

export async function POST(request: Request, context: Ctx) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  const contentType = request.headers.get("content-type") || ""
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData()
      const file = form.get("file")
      if (!(file instanceof Blob)) return badRequest("file is required")
      const buffer = Buffer.from(await file.arrayBuffer())
      const base64 = buffer.toString("base64")
      const result = await uploadReceiptAttachment(uid, {
        receiptId: context.params.id,
        base64,
        mimeType: file.type || "image/jpeg",
      })
      if (!result.ok) return badRequest(result.error)
      return NextResponse.json(result)
    }

    let body: { imageUrl?: string; base64?: string; mimeType?: string }
    try {
      body = await request.json()
    } catch {
      return badRequest("Invalid JSON body")
    }
    const result = await uploadReceiptAttachment(uid, {
      receiptId: context.params.id,
      imageUrl: body.imageUrl,
      base64: body.base64,
      mimeType: body.mimeType,
    })
    if (!result.ok) return badRequest(result.error)
    return NextResponse.json(result)
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Could not store receipt image"
    return badRequest(msg)
  }
}
