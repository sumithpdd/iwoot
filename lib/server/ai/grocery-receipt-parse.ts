import "server-only"
import { generateText } from "ai"
import { google } from "@ai-sdk/google"
import { getGeminiModelId, hasGeminiApiKey } from "@/lib/server/gemini-model"
import { buildGroceryReceiptPrompt } from "@/lib/server/ai/grocery-receipt-prompt"
import { prepareReceiptForSave } from "@/lib/server/groceries"
import { buildAiUsage } from "@/lib/server/ai-usage"
import type { Receipt, ReceiptItem } from "@/lib/types/receipt"
import { parseEuropeanDecimal } from "@/lib/utils/european-decimal"
import { normalizeGroceryCategory } from "@/lib/utils/grocery-categories"
import { translateGroceryItemName } from "@/lib/utils/grocery-translate"
import { assertSafeRemoteUrl } from "@/lib/utils/ssrf"
import { previewBytesForModel } from "@/lib/server/image-process"
import { assertImageOrPdfMagic } from "@/lib/utils/file-magic"
import { withRetry } from "@/lib/utils/retry"

export interface GroceryReceiptScanResult {
  answer: string
  draft: Omit<Receipt, "id" | "createdAt" | "updatedAt">
  usage: {
    inputTokens: number
    outputTokens: number
    totalTokens: number
    estimatedCostUsd?: number | null
    durationMs?: number
    modelId?: string
  }
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

function emptyDraft(uid: string, note: string): GroceryReceiptScanResult {
  return {
    answer: note,
    draft: {
      receiptNumber: "",
      storeName: "",
      receiptDate: "",
      receiptDateUnknown: true,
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
  const parsed = parseEuropeanDecimal(value)
  if (parsed != null) return parsed
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function optionalNumber(value: unknown): number | undefined {
  if (value == null || value === "") return undefined
  const parsed = parseEuropeanDecimal(value)
  return parsed == null ? undefined : parsed
}

export async function loadReceiptImageBytes(params: {
  buffer?: Buffer
  mimeType?: string
  imageUrl?: string
  base64?: string
  file?: { download_url?: string; mime_type?: string }
  preview?: boolean
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const finish = async (buffer: Buffer, mimeType: string) => {
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new Error("Receipt image must be less than 5MB")
    }
    assertImageOrPdfMagic(buffer, false)
    if (params.preview === false) {
      return {
        buffer,
        mimeType: mimeType.startsWith("image/") ? mimeType : "image/jpeg",
      }
    }
    return previewBytesForModel(buffer, mimeType)
  }
  if (params.buffer) {
    return finish(params.buffer, params.mimeType || "image/jpeg")
  }
  if (params.base64) {
    const raw = params.base64.replace(/^data:[^;]+;base64,/, "")
    const buffer = Buffer.from(raw, "base64")
    return finish(buffer, params.mimeType || "image/jpeg")
  }
  const remoteUrl = params.imageUrl || params.file?.download_url
  if (remoteUrl) {
    const url = assertSafeRemoteUrl(remoteUrl)
    const res = await withRetry(async () => {
      const response = await fetch(url)
      if (!response.ok) throw new Error("Could not download receipt image")
      return response
    })
    const mimeType = res.headers.get("content-type") || "image/jpeg"
    if (!mimeType.startsWith("image/") && mimeType !== "application/octet-stream") {
      throw new Error("Receipt URL must be an image")
    }
    const buffer = Buffer.from(await res.arrayBuffer())
    return finish(buffer, mimeType)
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
  const started = Date.now()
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
    const quantity = optionalNumber(item.quantity)
    const packSize = optionalNumber(item.packSize)
    return {
      id: String(index + 1),
      productId: "",
      name,
      nameEn: translateGroceryItemName(name, String(item.nameEn || "")),
      category: normalizeGroceryCategory(item.category, "other"),
      quantity: quantity ?? 1,
      quantityUnknown: quantity == null,
      packSize,
      packSizeUnknown: packSize == null,
      unit: String(item.unit || "").trim() || undefined,
      brand: String(item.brand || "").trim() || undefined,
      barcode: String(item.barcode || "").trim() || undefined,
      originalPrice,
      discountedPrice,
      lineTotal: optionalNumber(item.lineTotal) ?? discountedPrice * (quantity ?? 1),
      sourceLine: index + 1,
      extractionConfidence: optionalNumber(item.confidence),
      reconciliationStatus: "extracted",
    }
  })

  const rawDate = String(parsed.receiptDate || "").trim()
  const receiptDate = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : ""

  const draftInput = {
    receiptNumber: String(parsed.receiptNumber || "").trim() || "scanned-receipt",
    storeName: String(parsed.storeName || "").trim() || "Unknown shop",
    storeAddress: String(parsed.storeAddress || "").trim() || undefined,
    receiptDate,
    receiptDateUnknown: !receiptDate,
    userId: uid,
    kind: parsed.kind === "household" ? "household" : "grocery",
    originalCurrency: String(parsed.originalCurrency || "DKK"),
    totalOriginal: optionalNumber(parsed.totalOriginal),
    vatOriginal: optionalNumber(parsed.vatOriginal),
    discountOriginal: optionalNumber(parsed.discountOriginal),
    depositOriginal: optionalNumber(parsed.depositOriginal),
    paymentMethod: String(parsed.paymentMethod || "").trim() || undefined,
    receiptTime: String(parsed.receiptTime || "").trim() || undefined,
    notes: String(parsed.notes || "").trim() || undefined,
    totalAmount: 0,
    ocrConfidence: optionalNumber(parsed.ocrConfidence),
    processingStatus: items.length ? "extracted" : "partial",
    items: items.length
      ? items
      : [
          {
            id: "1",
            productId: "",
            name: "Unreadable item",
            quantity: 1,
            quantityUnknown: true,
            discountedPrice: 0,
            reconciliationStatus: "needs_review",
          },
        ],
  } as Omit<Receipt, "id" | "createdAt" | "updatedAt">

  const draft = await prepareReceiptForSave(uid, draftInput, { persistStore: false })
  const usageSnap = buildAiUsage({
    modelId,
    inputTokens: usage?.inputTokens,
    outputTokens: usage?.outputTokens,
    totalTokens: usage?.totalTokens,
    durationMs: Date.now() - started,
    success: true,
  })
  const answer =
    String(parsed.answer || "").trim() ||
    `${draft.storeName} ${draft.receiptDate || "unknown date"}: ${draft.items.length} items, ${draft.totalOriginal?.toFixed(2)} ${draft.originalCurrency} → ${draft.totalAmount.toFixed(2)} ${draft.homeCurrency}.`

  return {
    answer,
    draft: { ...draft, lastAiUsage: usageSnap },
    usage: {
      inputTokens: usageSnap.inputTokens,
      outputTokens: usageSnap.outputTokens,
      totalTokens: usageSnap.totalTokens,
      estimatedCostUsd: usageSnap.estimatedCostUsd,
      durationMs: usageSnap.durationMs,
      modelId,
    },
  }
}
