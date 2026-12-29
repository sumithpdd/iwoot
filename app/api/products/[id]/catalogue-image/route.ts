import { NextResponse } from "next/server"
import { getAuthContext, unauthorized, badRequest } from "@/lib/server/require-auth"
import { reuseCatalogueProductImage } from "@/lib/server/resale/catalogue-image-reuse"

export const runtime = "nodejs"
type Ctx = { params: { id: string } }

export async function POST(request: Request, context: Ctx) {
  const auth = await getAuthContext(request)
  if (!auth) return unauthorized()
  let body: { sourceProductId?: string }
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }
  if (!body.sourceProductId) return badRequest("sourceProductId is required")
  const result = await reuseCatalogueProductImage(auth.uid, {
    targetProductId: context.params.id,
    sourceProductId: body.sourceProductId,
  })
  if (!result.ok) return badRequest(result.error)
  return NextResponse.json(result)
}
