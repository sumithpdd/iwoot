export interface AiUsageLike {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
  estimatedCostUsd?: number | null
  durationMs?: number
  modelId?: string
  success?: boolean
}

export function formatEstimatedCostUsd(cost: number | null | undefined): string {
  if (cost == null || !Number.isFinite(cost)) return "cost unavailable"
  return `~$${cost}`
}

export function formatAiUsageLine(usage: AiUsageLike | null | undefined): string {
  if (!usage) return "AI usage not recorded"
  const tokens = usage.totalTokens ?? (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0)
  const cost = formatEstimatedCostUsd(usage.estimatedCostUsd)
  const status = usage.success === false ? "failed" : "ok"
  const model = usage.modelId ? ` · ${usage.modelId}` : ""
  return `${tokens} tokens · ${cost} · ${status}${model}`
}
