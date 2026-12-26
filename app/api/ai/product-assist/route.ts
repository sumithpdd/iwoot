import { generateText } from "ai"
import { google } from "@ai-sdk/google"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import { gatherCatalogHints } from "@/lib/catalog/gather-catalog-hints"
import {
  getGeminiModelId,
  hasGeminiApiKey,
} from "@/lib/server/gemini-model"
import { buildProductAssistPrompt } from "@/lib/server/ai/product-assist-prompt"
import { DEMO_PRODUCT_ASSIST_FIELDS } from "@/lib/server/ai/demo-fixtures"
import { buildAiUsage } from "@/lib/server/ai-usage"

export const runtime = "nodejs"

const GROUNDING_KEYS = [
  "name",
  "brand",
  "model",
  "sku",
  "category",
  "website",
  "color",
  "size",
  "description",
  "notes",
  "originalPrice",
  "currentPrice",
  "priceBought",
  "targetPrice",
  "date",
  "purchaseLocation",
  "condition",
  "warrantyExpiry",
  "listingStatus",
  "listingPlatforms",
  "soldAt",
  "soldWhere",
] as const

function pickGrounding(current: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const k of GROUNDING_KEYS) {
    if (current[k] !== undefined && current[k] !== "") {
      out[k] = current[k]
    }
  }
  return out
}

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  let body: {
    prompt?: string
    field?: string
    productType?: "want" | "have"
    currentValues?: Record<string, unknown>
  }
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""
  if (!prompt) {
    return badRequest("prompt is required")
  }
  if (prompt.length > 4000) {
    return badRequest("prompt too long")
  }

  const productType = body.productType === "have" ? "have" : "want"
  const field = typeof body.field === "string" ? body.field : ""
  const current = body.currentValues ?? {}
  const grounding = pickGrounding(current)

  const modelId = getGeminiModelId()
  if (!hasGeminiApiKey()) {
    return Response.json({
      ...DEMO_PRODUCT_ASSIST_FIELDS,
      usage: buildAiUsage({
        modelId,
        durationMs: 0,
        success: true,
        cached: true,
      }),
    })
  }

  const { summaryForPrompt } = await gatherCatalogHints(current)
  const started = Date.now()

  try {
    const { text, usage } = await generateText({
      model: google(modelId),
      prompt: buildProductAssistPrompt({
        productType,
        field,
        groundingJson: JSON.stringify(grounding, null, 2),
        catalogueSummary: summaryForPrompt,
        userPrompt: prompt,
      }),
    })

    const usageSnap = buildAiUsage({
      modelId,
      inputTokens: usage?.inputTokens,
      outputTokens: usage?.outputTokens,
      totalTokens: usage?.totalTokens,
      durationMs: Date.now() - started,
      success: true,
    })
    console.info("[product-assist] usage", {
      uid,
      modelId,
      inputTokens: usageSnap.inputTokens,
      outputTokens: usageSnap.outputTokens,
      totalTokens: usageSnap.totalTokens,
      estimatedCostUsd: usageSnap.estimatedCostUsd,
    })

    const cleaned = text
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```$/i, "")
      .trim()
    const parsed = JSON.parse(cleaned) as { fields?: Record<string, unknown> }
    const fields =
      parsed.fields && typeof parsed.fields === "object" ? parsed.fields : {}

    return Response.json({
      fields,
      usage: usageSnap,
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Generation failed"
    console.warn("[product-assist] failed", { uid, modelId, error: msg })
    return badRequest(msg)
  }
}
