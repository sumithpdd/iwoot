import { describe, expect, it } from "vitest"
import {
  formatAiUsageLine,
  formatEstimatedCostUsd,
} from "@/lib/utils/ai-usage-format"

describe("AI usage formatting", () => {
  it("reports unavailable cost instead of zero when rates are missing", () => {
    expect(formatEstimatedCostUsd(null)).toBe("cost unavailable")
    expect(formatEstimatedCostUsd(undefined)).toBe("cost unavailable")
    expect(formatAiUsageLine({ totalTokens: 120, estimatedCostUsd: null })).toContain(
      "cost unavailable"
    )
  })

  it("shows a labelled estimate when a cost is present", () => {
    expect(formatEstimatedCostUsd(0.0123)).toBe("~$0.0123")
  })
})
