export interface RetryOptions {
  attempts?: number
  delayMs?: number
  shouldRetry?: (error: unknown) => boolean
}

function defaultShouldRetry(error: unknown): boolean {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase()
    if (msg.includes("not authenticated") || msg.includes("401") || msg.includes("403")) {
      return false
    }
    if (/\b4\d\d\b/.test(msg) && !msg.includes("408") && !msg.includes("429")) {
      return false
    }
  }
  return true
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const attempts = options.attempts ?? 3
  const delayMs = options.delayMs ?? 400
  const shouldRetry = options.shouldRetry ?? defaultShouldRetry
  let lastError: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      if (i === attempts - 1 || !shouldRetry(error)) throw error
      await new Promise((resolve) => setTimeout(resolve, delayMs * (i + 1)))
    }
  }
  throw lastError
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}
