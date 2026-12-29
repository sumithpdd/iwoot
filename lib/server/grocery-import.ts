import "server-only"
import { prepareReceiptForSave } from "@/lib/server/groceries"
import {
  createReceiptDoc,
  createReceiptDocWithId,
  findShoppingReceiptDuplicate,
  getReceiptById,
  listReceiptsByUser,
  updateReceiptDoc,
} from "@/lib/server/repositories/receipts.repository"
import {
  addProductImageReference,
  enrichReceiptsWithCatalogueThumbs,
  fillMissingGroceryImages,
  identifyAndStoreGroceryProduct,
  searchGroceryProducts,
  setProductThumbnail,
  syncGroceryCatalogueFromReceipt,
  upsertGroceryProduct,
} from "@/lib/server/grocery-catalogue"
import { uploadUserAssetDetailed } from "@/lib/server/storage-admin"
import { loadReceiptImageBytes } from "@/lib/server/ai/grocery-receipt-parse"
import { parseGroceryReceiptImage } from "@/lib/server/ai/grocery-receipt-parse"
import { validateReceipt } from "@/lib/validators/receipt.validator"
import type { Receipt } from "@/lib/types/receipt"
import { isShoppingReceipt } from "@/lib/types/receipt"
import { isClientEntityId } from "@/lib/utils/client-entity-id"
import { groceryPriceHistory } from "@/lib/utils/grocery-history"
import { getUserSettings } from "@/lib/server/repositories/user-settings.repository"

export type ReceiptImageInput = {
  imageUrl?: string
  base64?: string
  mimeType?: string
  file?: {
    download_url: string
    file_id?: string
    mime_type?: string
    file_name?: string
  }
  buffer?: Buffer
}

function hasImageInput(input?: ReceiptImageInput | null): boolean {
  return Boolean(
    input?.buffer ||
      input?.base64?.trim() ||
      input?.imageUrl?.trim() ||
      input?.file?.download_url?.trim()
  )
}

async function persistReceiptImage(
  uid: string,
  receiptId: string,
  input: ReceiptImageInput
) {
  const image = await loadReceiptImageBytes({
    buffer: input.buffer,
    mimeType: input.mimeType || input.file?.mime_type,
    imageUrl: input.imageUrl || input.file?.download_url,
    base64: input.base64,
    preview: false,
  })
  const stored = await uploadUserAssetDetailed({
    buffer: image.buffer,
    contentType: image.mimeType,
    originalName: input.file?.file_name || "receipt.jpg",
    userId: uid,
    kind: "receipts",
    receiptId,
  })
  await updateReceiptDoc(receiptId, {
    receiptImage: stored.url,
    receiptImageThumbnail: stored.thumbnailUrl,
    receiptImageStatus: "uploaded",
  })
  return stored
}

async function attachCatalogueAndIdentify(
  uid: string,
  receiptId: string,
  prepared: Omit<Receipt, "id" | "createdAt" | "updatedAt">,
  options?: { incrementPurchase?: boolean; identify?: boolean }
) {
  const items = await syncGroceryCatalogueFromReceipt(
    uid,
    { ...prepared, id: receiptId },
    { incrementPurchase: options?.incrementPurchase }
  )
  await updateReceiptDoc(receiptId, { items })
  if (options?.identify) {
    for (const item of items) {
      if (item.groceryProductId) {
        await identifyAndStoreGroceryProduct(uid, item.groceryProductId)
      }
    }
  }
  return items
}

export async function saveGroceryReceipt(
  uid: string,
  draft: Omit<Receipt, "id" | "createdAt" | "updatedAt">,
  options?: {
    clientId?: string
    image?: ReceiptImageInput
    identify?: boolean
  }
) {
  const prepared = await prepareReceiptForSave(uid, {
    ...draft,
    userId: uid,
    receiptImageStatus: draft.receiptImage ? "uploaded" : "missing",
  })
  const validation = validateReceipt(prepared)
  if (!validation.valid) {
    return { ok: false as const, error: validation.errors.join(", ") }
  }

  const existing = await findShoppingReceiptDuplicate(uid, {
    storeName: prepared.storeName,
    receiptNumber: prepared.receiptNumber,
    receiptDate: prepared.receiptDate,
    totalOriginalMinor: prepared.totalOriginalMinor,
    importFingerprint: prepared.importFingerprint,
  })

  if (existing?.id) {
    if (hasImageInput(options?.image) && existing.receiptImageStatus !== "uploaded") {
      await persistReceiptImage(uid, existing.id, options!.image!)
    }
    await attachCatalogueAndIdentify(uid, existing.id, existing, {
      incrementPurchase: false,
      identify: false,
    })
    const receipt = await getReceiptById(existing.id)
    return {
      ok: true as const,
      receiptId: existing.id,
      created: false,
      duplicate: true,
      receiptImageStatus: receipt?.receiptImageStatus || (receipt?.receiptImage ? "uploaded" : "missing"),
      receipt,
    }
  }

  let receiptId: string
  if (options?.clientId) {
    if (!isClientEntityId(options.clientId)) {
      return { ok: false as const, error: "Invalid clientId" }
    }
    const taken = await getReceiptById(options.clientId)
    if (taken) return { ok: false as const, error: "Receipt id already exists" }
    receiptId = await createReceiptDocWithId(options.clientId, prepared)
  } else {
    receiptId = await createReceiptDoc(prepared)
  }

  await attachCatalogueAndIdentify(uid, receiptId, prepared, {
    incrementPurchase: true,
    identify: options?.identify === true,
  })

  if (hasImageInput(options?.image)) {
    await persistReceiptImage(uid, receiptId, options!.image!)
  }

  const receipt = await getReceiptById(receiptId)
  return {
    ok: true as const,
    receiptId,
    created: true,
    duplicate: false,
    receiptImageStatus: receipt?.receiptImage ? "uploaded" : "missing",
    receipt,
  }
}

export async function importGroceryReceipt(
  uid: string,
  args: {
    receiptNumber?: string
    storeName?: string
    receiptDate?: string
    receiptTime?: string
    kind?: "grocery" | "household"
    originalCurrency?: string
    totalOriginal?: number
    discountOriginal?: number
    vatOriginal?: number
    depositOriginal?: number
    paymentMethod?: string
    notes?: string
    items?: Array<{
      name: string
      nameEn?: string
      category?: string
      quantity?: number
      originalPrice?: number
      discountedPrice: number
      lineTotal?: number
      brand?: string
      barcode?: string
      packSize?: number
      unit?: string
    }>
    imageUrl?: string
    base64?: string
    mimeType?: string
    file?: ReceiptImageInput["file"]
    buffer?: Buffer
    identify?: boolean
  }
) {
  let draft: Omit<Receipt, "id" | "createdAt" | "updatedAt"> | null = null
  let usage = null as Receipt["lastAiUsage"] | null

  if (args.items?.length) {
    draft = {
      receiptNumber: args.receiptNumber || "",
      storeName: args.storeName || "",
      receiptDate: args.receiptDate || "",
      receiptTime: args.receiptTime,
      kind: args.kind ?? "grocery",
      originalCurrency: args.originalCurrency,
      totalOriginal: args.totalOriginal,
      discountOriginal: args.discountOriginal,
      vatOriginal: args.vatOriginal,
      depositOriginal: args.depositOriginal,
      paymentMethod: args.paymentMethod,
      notes: args.notes,
      userId: uid,
      totalAmount: 0,
      items: args.items.map((item, index) => ({
        id: String(index + 1),
        productId: "",
        name: item.name,
        nameEn: item.nameEn,
        category: item.category,
        quantity: item.quantity ?? 1,
        originalPrice: item.originalPrice ?? item.discountedPrice,
        discountedPrice: item.discountedPrice,
        lineTotal: item.lineTotal,
        brand: item.brand,
        barcode: item.barcode,
        packSize: item.packSize,
        unit: item.unit,
      })),
    }
  } else if (hasImageInput(args)) {
    const image = await loadReceiptImageBytes({
      imageUrl: args.imageUrl || args.file?.download_url,
      base64: args.base64,
      mimeType: args.mimeType || args.file?.mime_type,
    })
    const parsed = await parseGroceryReceiptImage(uid, image)
    draft = parsed.draft
    usage = parsed.draft.lastAiUsage ?? null
  } else {
    return { ok: false as const, error: "Receipt items or a receipt image are required" }
  }

  const saved = await saveGroceryReceipt(uid, { ...draft, lastAiUsage: usage || draft.lastAiUsage }, {
    image: hasImageInput(args) ? args : undefined,
    identify: args.identify === true,
  })
  return saved
}

export async function uploadReceiptAttachment(
  uid: string,
  args: {
    receiptId: string
    imageUrl?: string
    base64?: string
    mimeType?: string
    file?: ReceiptImageInput["file"]
  }
) {
  const receipt = await getReceiptById(args.receiptId)
  if (!receipt || receipt.userId !== uid) {
    return { ok: false as const, error: "Receipt not found" }
  }
  if (!isShoppingReceipt(receipt) && receipt.kind !== "inventory") {
    return { ok: false as const, error: "Receipt not found" }
  }
  if (!hasImageInput(args)) {
    return {
      ok: false as const,
      error: "Receipt image is required",
      receiptImageStatus: receipt.receiptImage ? "uploaded" : "missing",
    }
  }
  const stored = await persistReceiptImage(uid, args.receiptId, args)
  return {
    ok: true as const,
    receiptId: args.receiptId,
    receiptImage: stored.url,
    receiptImageThumbnail: stored.thumbnailUrl,
    receiptImageStatus: "uploaded" as const,
  }
}

export async function listGroceryTransactions(uid: string) {
  const receipts = await enrichReceiptsWithCatalogueThumbs(
    uid,
    (await listReceiptsByUser(uid)).filter(isShoppingReceipt)
  )
  return {
    count: receipts.length,
    receipts: receipts.map((receipt) => ({
      id: receipt.id,
      receiptNumber: receipt.receiptNumber,
      storeName: receipt.storeName,
      receiptDate: receipt.receiptDate,
      receiptTime: receipt.receiptTime ?? null,
      kind: receipt.kind,
      originalCurrency: receipt.originalCurrency,
      homeCurrency: receipt.homeCurrency,
      totalOriginal: receipt.totalOriginal,
      totalOriginalMinor: receipt.totalOriginalMinor ?? null,
      totalHome: receipt.totalAmount,
      discountOriginal: receipt.discountOriginal ?? null,
      vatOriginal: receipt.vatOriginal ?? null,
      depositOriginal: receipt.depositOriginal ?? null,
      paymentMethod: receipt.paymentMethod ?? null,
      receiptImageStatus: receipt.receiptImage
        ? "uploaded"
        : receipt.receiptImageStatus || "missing",
      itemCount: receipt.items?.length ?? 0,
      thumbnailUrl: receipt.items?.find((item) => item.thumbnailUrl)?.thumbnailUrl ?? null,
    })),
  }
}

export async function getGroceryTransaction(uid: string, receiptId: string) {
  const receipt = await getReceiptById(receiptId)
  if (!receipt || receipt.userId !== uid || !isShoppingReceipt(receipt)) {
    return { ok: false as const, error: "Grocery transaction not found" }
  }
  return {
    ok: true as const,
    receipt: {
      ...(await enrichReceiptsWithCatalogueThumbs(uid, [receipt]))[0],
      receiptImageStatus: receipt.receiptImage
        ? "uploaded"
        : receipt.receiptImageStatus || "missing",
    },
  }
}

export async function getGroceryPurchaseHistoryForUser(
  uid: string,
  args: { query?: string; category?: string; period?: "all" | "this_week" | "last_week" | "this_month" | "last_month" }
) {
  const [settings, receipts] = await Promise.all([
    getUserSettings(uid),
    listReceiptsByUser(uid),
  ])
  return groceryPriceHistory(await enrichReceiptsWithCatalogueThumbs(uid, receipts), {
    ...args,
    homeCurrency: settings.homeCurrency,
  })
}

export {
  addProductImageReference,
  fillMissingGroceryImages,
  searchGroceryProducts,
  setProductThumbnail,
  upsertGroceryProduct,
}
