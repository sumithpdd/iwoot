export interface AiUsageSnapshot {
  provider: "google"
  modelId: string
  inputTokens: number
  outputTokens: number
  totalTokens: number
  durationMs: number
  estimatedCostUsd: number | null
  success: boolean
  cached: boolean
}

function rate(name: string, fallback: number): number {
  const raw = process.env[name]
  const n = raw ? Number(raw) : fallback
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

/** Labelled estimate only. Rates come from env when the account price is known. */
export function estimateGeminiCostUsd(
  inputTokens: number,
  outputTokens: number
): number | null {
  const inPerMillion = process.env.GEMINI_INPUT_USD_PER_MILLION
  const outPerMillion = process.env.GEMINI_OUTPUT_USD_PER_MILLION
  if (!inPerMillion && !outPerMillion) return null
  const cost =
    (inputTokens * rate("GEMINI_INPUT_USD_PER_MILLION", 0) +
      outputTokens * rate("GEMINI_OUTPUT_USD_PER_MILLION", 0)) /
    1_000_000
  return Math.round(cost * 1_000_000) / 1_000_000
}

export function buildAiUsage(params: {
  modelId: string
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
  durationMs: number
  success: boolean
  cached?: boolean
}): AiUsageSnapshot {
  const inputTokens = params.inputTokens ?? 0
  const outputTokens = params.outputTokens ?? 0
  return {
    provider: "google",
    modelId: params.modelId,
    inputTokens,
    outputTokens,
    totalTokens: params.totalTokens ?? inputTokens + outputTokens,
    durationMs: params.durationMs,
    estimatedCostUsd: estimateGeminiCostUsd(inputTokens, outputTokens),
    success: params.success,
    cached: Boolean(params.cached),
  }
}
