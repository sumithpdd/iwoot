import "server-only"

/**
 * Demo-mode payloads when GOOGLE_GENERATIVE_AI_API_KEY is missing.
 * Same response shapes as live endpoints — never invent inventory writes.
 */

export const DEMO_PRODUCT_ASSIST_FIELDS = {
  fields: {
    notes:
      "Demo mode: Gemini API key not configured. No model call was made. Set GOOGLE_GENERATIVE_AI_API_KEY to enable assist.",
  },
} as const

export function demoChatPlainText(): string {
  return "Demo mode: Gemini is not configured on this server (missing GOOGLE_GENERATIVE_AI_API_KEY). Inventory tools are still available via MCP when authenticated; in-app chat needs the API key."
}
