import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import {
  loadReceiptImageBytes,
  parseGroceryReceiptImage,
} from "@/lib/server/ai/grocery-receipt-parse"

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
      if (!(file instanceof Blob)) {
        return badRequest("file is required")
      }
      const buffer = Buffer.from(await file.arrayBuffer())
      const mimeType = file.type || "image/jpeg"
      if (!mimeType.startsWith("image/")) {
        return badRequest("Receipt file must be an image")
      }
      const image = await loadReceiptImageBytes({ buffer, mimeType })
      const result = await parseGroceryReceiptImage(uid, image)
      return Response.json(result)
    }

    let body: { imageUrl?: string; base64?: string; mimeType?: string }
    try {
      body = await request.json()
    } catch {
      return badRequest("Invalid JSON body")
    }
    const image = await loadReceiptImageBytes({
      imageUrl: typeof body.imageUrl === "string" ? body.imageUrl : undefined,
      base64: typeof body.base64 === "string" ? body.base64 : undefined,
      mimeType: typeof body.mimeType === "string" ? body.mimeType : undefined,
    })
    const result = await parseGroceryReceiptImage(uid, image)
    return Response.json(result)
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Could not read receipt"
    return badRequest(msg)
  }
}
