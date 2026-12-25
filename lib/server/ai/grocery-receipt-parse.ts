import "server-only"
import { generateText } from "ai"
import { google } from "@ai-sdk/google"
import { getGeminiModelId, hasGeminiApiKey } from "@/lib/server/gemini-model"
import { buildGroceryReceiptPrompt } from "@/lib/server/ai/grocery-receipt-prompt"
import { prepareReceiptForSave } from "@/lib/server/groceries"
import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import { normalizeGroceryCategory } from "@/lib/utils/grocery-categories"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"
import { assertSafeRemoteUrl } from "@/lib/utils/ssrf"

export interface GroceryReceiptScanResult {
  answer: string
  draft: Omit<Receipt, "id" | "createdAt" | "updatedAt">
  usage: { inputTokens: number; outputTokens: number; totalTokens: number }
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

function emptyDraft(uid: string, note: string): GroceryReceiptScanResult {
  return {
    answer: note,
    draft: {
      receiptNumber: "",
      storeName: "",
      receiptDate: new Date().toISOString().slice(0, 10),
      userId: uid,
      kind: "grocery",
      originalCurrency: "DKK",
      totalAmount: 0,
      items: [],
    },
    usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
  }
}

function parseModelJson(text: string): Record<string, unknown> {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/i, "")
    .trim()
  return JSON.parse(cleaned) as Record<string, unknown>
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

export async function loadReceiptImageBytes(params: {
  buffer?: Buffer
  mimeType?: string
  imageUrl?: string
  base64?: string
}): Promise<{ buffer: Buffer; mimeType: string }> {
  if (params.buffer) {
    if (params.buffer.length > MAX_IMAGE_BYTES) {
      throw new Error("Receipt image must be less than 5MB")
    }
    return {
      buffer: params.buffer,
      mimeType: params.mimeType || "image/jpeg",
    }
  }
  if (params.base64) {
    const raw = params.base64.replace(/^data:[^;]+;base64,/, "")
    const buffer = Buffer.from(raw, "base64")
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new Error("Receipt image must be less than 5MB")
    }
    return { buffer, mimeType: params.mimeType || "image/jpeg" }
  }
  if (params.imageUrl) {
    const url = assertSafeRemoteUrl(params.imageUrl)
    const res = await fetch(url)
    if (!res.ok) throw new Error("Could not download receipt image")
    const mimeType = res.headers.get("content-type") || "image/jpeg"
    if (!mimeType.startsWith("image/")) {
      throw new Error("Receipt URL must be an image")
    }
    const buffer = Buffer.from(await res.arrayBuffer())
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new Error("Receipt image must be less than 5MB")
    }
    return { buffer, mimeType }
  }
  throw new Error("Receipt image is required")
}

export async function parseGroceryReceiptImage(
  uid: string,
  image: { buffer: Buffer; mimeType: string }
): Promise<GroceryReceiptScanResult> {
  if (!hasGeminiApiKey()) {
    return emptyDraft(
      uid,
      "Demo mode: Gemini is not configured, so the receipt image was not read. Add items manually or set GOOGLE_GENERATIVE_AI_API_KEY."
    )
  }

  const modelId = getGeminiModelId()
  const { text, usage } = await generateText({
    model: google(modelId),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: buildGroceryReceiptPrompt() },
          {
            type: "file",
            data: image.buffer,
            mediaType: image.mimeType.startsWith("image/")
              ? image.mimeType
              : "image/jpeg",
          },
        ],
      },
    ],
  })

  console.info("[grocery-receipt] usage", {
    uid,
    modelId,
    inputTokens: usage?.inputTokens,
    outputTokens: usage?.outputTokens,
    totalTokens: usage?.totalTokens,
  })

  const parsed = parseModelJson(text)
  const rawItems = Array.isArray(parsed.items) ? parsed.items : []
  const items: ReceiptItem[] = rawItems.slice(0, 80).map((row, index) => {
    const item = row as Record<string, unknown>
    const name = String(item.name || `Item ${index + 1}`).trim()
    const discountedPrice = asNumber(item.discountedPrice)
    const originalPrice = asNumber(item.originalPrice, discountedPrice)
    return {
      id: String(index + 1),
      productId: "",
      name,
      nameEn: translateGroceryItemName(name, String(item.nameEn || "")),
      category: normalizeGroceryCategory(item.category, "other"),
      quantity: Math.max(1, asNumber(item.quantity, 1)),
      originalPrice,
      discountedPrice,
    }
  })

  const draftInput = {
    receiptNumber: String(parsed.receiptNumber || "").trim() || "scanned-receipt",
    storeName: String(parsed.storeName || "").trim() || "Unknown shop",
    storeAddress: String(parsed.storeAddress || "").trim() || undefined,
    receiptDate: String(parsed.receiptDate || new Date().toISOString()).slice(0, 10),
    userId: uid,
    kind: parsed.kind === "household" ? "household" : "grocery",
    originalCurrency: String(parsed.originalCurrency || "DKK"),
    totalOriginal: asNumber(parsed.totalOriginal) || undefined,
    vatOriginal: parsed.vatOriginal == null ? undefined : asNumber(parsed.vatOriginal),
    notes: String(parsed.notes || "").trim() || undefined,
    totalAmount: 0,
    items: items.length
      ? items
      : [
          {
            id: "1",
            productId: "",
            name: "Unreadable item",
            quantity: 1,
            discountedPrice: 0,
          },
        ],
  } as Omit<Receipt, "id" | "createdAt" | "updatedAt">

  const draft = await prepareReceiptForSave(uid, draftInput, { persistStore: false })
  const answer =
    String(parsed.answer || "").trim() ||
    `${draft.storeName} ${draft.receiptDate}: ${draft.items.length} items, ${draft.totalOriginal?.toFixed(2)} ${draft.originalCurrency} → ${draft.totalAmount.toFixed(2)} ${draft.homeCurrency}.`

  return {
    answer,
    draft,
    usage: {
      inputTokens: usage?.inputTokens ?? 0,
      outputTokens: usage?.outputTokens ?? 0,
      totalTokens: usage?.totalTokens ?? 0,
    },
  }
}
