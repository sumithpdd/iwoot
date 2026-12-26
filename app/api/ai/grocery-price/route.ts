import { generateText } from "ai"
import { google } from "@ai-sdk/google"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import {
  getGeminiModelId,
  hasGeminiApiKey,
} from "@/lib/server/gemini-model"
import { answerGroceryPriceQuery } from "@/lib/server/groceries"
import { buildGroceryPricePrompt } from "@/lib/server/ai/grocery-price-prompt"
import { buildAiUsage } from "@/lib/server/ai-usage"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  let body: { query?: string }
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }

  const query = typeof body.query === "string" ? body.query.trim() : ""
  if (!query) return badRequest("query is required")
  if (query.length > 500) return badRequest("query too long")

  const facts = await answerGroceryPriceQuery(uid, query)
  const payloadFacts = {
    summary: facts.summary,
    parsed: facts.parsed,
    history: {
      query: facts.history.query,
      period: facts.history.period,
      homeCurrency: facts.history.homeCurrency,
      latest: facts.history.latest,
      averagePaidHome: facts.history.averagePaidHome,
      minPaidHome: facts.history.minPaidHome,
      maxPaidHome: facts.history.maxPaidHome,
      points: facts.history.points.slice(0, 20),
    },
  }

  const modelId = getGeminiModelId()
  if (!hasGeminiApiKey()) {
    return Response.json({
      answer: facts.summary,
      facts: payloadFacts,
      usage: buildAiUsage({
        modelId,
        durationMs: 0,
        success: true,
        cached: true,
      }),
    })
  }

  const started = Date.now()
  try {
    const { text, usage } = await generateText({
      model: google(modelId),
      prompt: buildGroceryPricePrompt(JSON.stringify(payloadFacts), query),
    })
    const usageSnap = buildAiUsage({
      modelId,
      inputTokens: usage?.inputTokens,
      outputTokens: usage?.outputTokens,
      totalTokens: usage?.totalTokens,
      durationMs: Date.now() - started,
      success: true,
    })
    console.info("[grocery-price] usage", {
      uid,
      modelId,
      inputTokens: usageSnap.inputTokens,
      outputTokens: usageSnap.outputTokens,
      totalTokens: usageSnap.totalTokens,
      estimatedCostUsd: usageSnap.estimatedCostUsd,
    })
    return Response.json({
      answer: text.trim() || facts.summary,
      facts: payloadFacts,
      usage: usageSnap,
    })
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Generation failed"
    console.warn("[grocery-price] failed", { uid, modelId, error: msg })
    return Response.json({
      answer: facts.summary,
      facts: payloadFacts,
      usage: buildAiUsage({
        modelId,
        durationMs: Date.now() - started,
        success: false,
      }),
    })
  }
}
