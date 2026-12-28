import "server-only"
import { generateText } from "ai"
import { google } from "@ai-sdk/google"
import { getGeminiModelId, hasGeminiApiKey } from "@/lib/server/gemini-model"
import { buildAiUsage } from "@/lib/server/ai-usage"
import { buildGroceryProductIdentifyPrompt } from "@/lib/server/ai/grocery-product-identify-prompt"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"
import type { GroceryVerificationStatus } from "@/lib/types/grocery-product"

export interface GroceryIdentifyResult {
  nameEn: string | null
  brand: string | null
  packSize: number | null
  unit: string | null
  barcode: string | null
  category: string | null
  verificationStatus: GroceryVerificationStatus
  imageHint: string | null
  confidence: number | null
  notes: string | null
  usage: ReturnType<typeof buildAiUsage> | null
}

function parseJson(text: string): Record<string, unknown> {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/i, "")
    .trim()
  return JSON.parse(cleaned) as Record<string, unknown>
}

function optionalString(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function optionalNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

export async function identifyGroceryProduct(
  uid: string,
  input: {
    name: string
    nameEn?: string
    brand?: string
    packSize?: number
    unit?: string
  }
): Promise<GroceryIdentifyResult> {
  const fallback: GroceryIdentifyResult = {
    nameEn: translateGroceryItemName(input.name, input.nameEn) || null,
    brand: input.brand?.trim() || null,
    packSize: input.packSize ?? null,
    unit: input.unit?.trim() || null,
    barcode: null,
    category: null,
    verificationStatus: "unverified",
    imageHint: null,
    confidence: null,
    notes: hasGeminiApiKey()
      ? null
      : "Demo mode: Gemini is not configured, so identification used till text only.",
    usage: null,
  }

  if (!hasGeminiApiKey()) return fallback

  const modelId = getGeminiModelId()
  const started = Date.now()
  try {
    const { text, usage } = await generateText({
      model: google(modelId),
      prompt: buildGroceryProductIdentifyPrompt(input),
    })
    const parsed = parseJson(text)
    const usageSnap = buildAiUsage({
      modelId,
      inputTokens: usage?.inputTokens,
      outputTokens: usage?.outputTokens,
      totalTokens: usage?.totalTokens,
      durationMs: Date.now() - started,
      success: true,
    })
    console.info("[grocery-identify] usage", {
      uid,
      modelId,
      inputTokens: usageSnap.inputTokens,
      outputTokens: usageSnap.outputTokens,
      totalTokens: usageSnap.totalTokens,
    })
    const status = optionalString(parsed.verificationStatus)
    return {
      nameEn: optionalString(parsed.nameEn) || fallback.nameEn,
      brand: optionalString(parsed.brand) || fallback.brand,
      packSize: optionalNumber(parsed.packSize) ?? fallback.packSize,
      unit: optionalString(parsed.unit) || fallback.unit,
      barcode: optionalString(parsed.barcode),
      category: optionalString(parsed.category),
      verificationStatus:
        status === "verified" || status === "representative"
          ? status
          : "unverified",
      imageHint: optionalString(parsed.imageHint),
      confidence: optionalNumber(parsed.confidence),
      notes: optionalString(parsed.notes),
      usage: usageSnap,
    }
  } catch (error) {
    console.info("[grocery-identify] failed", {
      uid,
      modelId,
      error: error instanceof Error ? error.message : "identify failed",
    })
    return {
      ...fallback,
      notes: "Identification failed; till text was kept.",
      usage: buildAiUsage({
        modelId,
        durationMs: Date.now() - started,
        success: false,
      }),
    }
  }
}
