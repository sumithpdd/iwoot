import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { estimateGeminiCostUsd } from "@/lib/server/ai-usage"

describe("estimateGeminiCostUsd", () => {
  afterEach(() => {
    delete process.env.GEMINI_INPUT_USD_PER_MILLION
    delete process.env.GEMINI_OUTPUT_USD_PER_MILLION
  })

  it("returns null when pricing environment variables are missing", () => {
    delete process.env.GEMINI_INPUT_USD_PER_MILLION
    delete process.env.GEMINI_OUTPUT_USD_PER_MILLION
    expect(estimateGeminiCostUsd(1000, 500)).toBeNull()
  })

  it("returns a numeric estimate when rates are configured", () => {
    process.env.GEMINI_INPUT_USD_PER_MILLION = "0.1"
    process.env.GEMINI_OUTPUT_USD_PER_MILLION = "0.4"
    expect(estimateGeminiCostUsd(1_000_000, 1_000_000)).toBe(0.5)
  })
})
