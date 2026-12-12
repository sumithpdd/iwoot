import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai"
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
import { buildUserInventoryContext } from "@/lib/server/chat-user-inventory"
import { buildInventoryChatTools } from "@/lib/server/ai/inventory-tools"
import { buildChatSystemPrompt } from "@/lib/server/ai/chat-system-prompt"
import { demoChatPlainText } from "@/lib/server/ai/demo-fixtures"

export const runtime = "nodejs"
export const maxDuration = 60

function demoChatStreamResponse() {
  const text = demoChatPlainText()
  const id = "demo-text"
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: "text-start", id })
      writer.write({ type: "text-delta", id, delta: text })
      writer.write({ type: "text-end", id })
    },
  })
  return createUIMessageStreamResponse({ stream })
}

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  let body: { messages?: UIMessage[] }
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }

  const messages = body.messages
  if (!messages?.length) {
    return badRequest("messages are required")
  }

  if (!hasGeminiApiKey()) {
    // Demo mode: same auth gate + UI stream shape — no model call, no key leak.
    console.info("[chat] demo mode", { uid })
    return demoChatStreamResponse()
  }

  const modelId = getGeminiModelId()

  let inventory =
    "USER INVENTORY: unavailable this request. If asked what they own, say you could not load their tracker and ask them to retry."
  try {
    inventory = await buildUserInventoryContext(uid)
  } catch (e: unknown) {
    console.warn(
      "[chat] inventory load failed",
      { uid },
      e instanceof Error ? e.message : e
    )
  }

  try {
    const modelMessages = await convertToModelMessages(messages)
    const tools = buildInventoryChatTools(uid)

    const result = streamText({
      model: google(modelId),
      system: buildChatSystemPrompt(inventory),
      messages: modelMessages,
      tools,
      stopWhen: stepCountIs(10),
      onFinish: ({ usage }) => {
        console.info("[chat] usage", {
          uid,
          modelId,
          inputTokens: usage?.inputTokens,
          outputTokens: usage?.outputTokens,
          totalTokens: usage?.totalTokens,
        })
      },
    })

    return result.toUIMessageStreamResponse()
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Chat failed"
    console.warn("[chat] failed", { uid, modelId, error: msg })
    return badRequest(msg)
  }
}
