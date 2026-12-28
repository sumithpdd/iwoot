import { NextResponse } from "next/server"
import {
  getUidFromRequest,
  unauthorized,
  badRequest,
} from "@/lib/server/require-auth"
import * as repo from "@/lib/server/repositories/receipts.repository"
import * as storesRepo from "@/lib/server/repositories/stores.repository"
import { validateReceipt } from "@/lib/validators/receipt.validator"
import { Receipt } from "@/lib/types/receipt"
import { isClientEntityId } from "@/lib/utils/client-entity-id"
import { prepareReceiptForSave } from "@/lib/server/groceries"
import { saveGroceryReceipt } from "@/lib/server/grocery-import"
import { isShoppingReceipt } from "@/lib/types/receipt"

export async function GET(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  const receipts = await repo.listReceiptsByUser(uid)
  return NextResponse.json(receipts)
}

export async function POST(request: Request) {
  const uid = await getUidFromRequest(request)
  if (!uid) return unauthorized()

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return badRequest("Invalid JSON body")
  }

  const clientId =
    typeof body.clientId === "string" ? body.clientId.trim() : ""
  delete body.clientId

  const receiptData = {
    ...body,
    userId: uid,
  } as Omit<Receipt, "id" | "createdAt" | "updatedAt">

  if ((receiptData as { storeId?: unknown }).storeId === null) {
    delete (receiptData as { storeId?: unknown }).storeId
  }

  if (typeof (receiptData as { storeId?: unknown }).storeId === "string") {
    const sid = (receiptData as { storeId: string }).storeId.trim()
    if (sid) {
      const s = await storesRepo.getStoreById(sid)
      if (!s || s.userId !== uid) {
        return badRequest("Invalid store reference")
      }
      ;(receiptData as { storeId: string }).storeId = sid
    } else {
      delete (receiptData as { storeId?: string }).storeId
    }
  }

  if (isShoppingReceipt(receiptData)) {
    try {
      const saved = await saveGroceryReceipt(uid, receiptData, {
        clientId: clientId || undefined,
      })
      if (!saved.ok) return badRequest(saved.error)
      return NextResponse.json({
        id: saved.receiptId,
        created: saved.created,
        duplicate: saved.duplicate,
        receiptImageStatus: saved.receiptImageStatus,
      })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not save grocery receipt"
      return badRequest(msg)
    }
  }

  let prepared = receiptData
  try {
    prepared = await prepareReceiptForSave(uid, receiptData)
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Could not convert receipt currency"
    return badRequest(msg)
  }

  const validation = validateReceipt(prepared)
  if (!validation.valid) {
    return badRequest(validation.errors.join(", "))
  }

  if (clientId) {
    if (!isClientEntityId(clientId)) {
      return badRequest("Invalid clientId")
    }
    const existing = await repo.getReceiptById(clientId)
    if (existing) {
      return badRequest("Receipt id already exists")
    }
    const id = await repo.createReceiptDocWithId(clientId, prepared)
    return NextResponse.json({ id })
  }

  const id = await repo.createReceiptDoc(prepared)
  return NextResponse.json({ id })
}
