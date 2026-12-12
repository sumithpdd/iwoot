import "server-only"

/**
 * Google Gemini model id for AI SDK (`@ai-sdk/google`).
 * Model IDs come from env only — never hardcode product display names here.
 * `gemini-2.5-flash` is blocked for many new API keys — prefer the latest flash alias.
 */
export function getGeminiModelId(): string {
  const fromEnv =
    process.env.GEMINI_MODEL?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_MODEL?.trim() ||
    ""
  if (fromEnv === "gemini-2.5-flash" || fromEnv === "gemini-2.5-flash-lite") {
    return "gemini-flash-latest"
  }
  return fromEnv || "gemini-flash-latest"
}

/** True when a server-side Gemini API key is configured. */
export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim())
}
