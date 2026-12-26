import { NextResponse } from "next/server"
import { getUidFromRequest, unauthorized, badRequest } from "@/lib/server/require-auth"
import { importUserAssetFromUrl } from "@/lib/server/resale/product-media"

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  let body: {
    url?: string
    folder?: string
    productId?: string
    receiptId?: string
  }
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }

  const url = typeof body.url === "string" ? body.url.trim() : ""
  const folder = body.folder === "receipts" ? "receipts" : body.folder === "products" ? "products" : null
  if (!url) return badRequest("url is required")
  if (!folder) return badRequest("folder must be products or receipts")

  const productId =
    typeof body.productId === "string" && body.productId.trim()
      ? body.productId.trim()
      : undefined
  const receiptId =
    typeof body.receiptId === "string" && body.receiptId.trim()
      ? body.receiptId.trim()
      : undefined

  const result = await importUserAssetFromUrl(uid, {
    url,
    folder,
    productId,
    receiptId,
  })
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  return NextResponse.json({
    url: result.url,
    thumbnailUrl: result.thumbnailUrl,
    originalUrl: result.originalUrl,
    mimeType: result.mimeType,
    originalMimeType: result.originalMimeType,
    checksum: result.checksum,
    sizeBytes: result.sizeBytes,
    width: result.width,
    height: result.height,
    sourceUrl: result.sourceUrl,
  })
}
