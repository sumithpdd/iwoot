import { describe, expect, it, vi } from "vitest"
import { isRetryableHttpStatus, withRetry } from "@/lib/utils/retry"

describe("withRetry", () => {
  it("retries transient failures then succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("Upload failed (503)"))
      .mockResolvedValueOnce("ok")
    await expect(withRetry(fn, { attempts: 3, delayMs: 1 })).resolves.toBe("ok")
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it("does not retry auth failures", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("Not authenticated"))
    await expect(withRetry(fn, { attempts: 3, delayMs: 1 })).rejects.toThrow(
      "Not authenticated"
    )
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe("isRetryableHttpStatus", () => {
  it("retries 5xx and 429", () => {
    expect(isRetryableHttpStatus(503)).toBe(true)
    expect(isRetryableHttpStatus(429)).toBe(true)
    expect(isRetryableHttpStatus(400)).toBe(false)
  })
})
