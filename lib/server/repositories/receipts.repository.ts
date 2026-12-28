import admin from "firebase-admin"
import { getAdminFirestore } from "@/lib/server/firebase-admin"
import { Receipt, isShoppingReceipt } from "@/lib/types/receipt"
import { stripUndefinedDeep } from "@/lib/utils/firestore-sanitize"
import { groceryReceiptFingerprint } from "@/lib/utils/grocery-product-key"

const COLLECTION = "receipts"

export async function listReceiptsByUser(userId: string): Promise<Receipt[]> {
  const db = getAdminFirestore()
  const snapshot = await db
    .collection(COLLECTION)
    .where("userId", "==", userId)
    .get()

  const receipts = snapshot.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  })) as Receipt[]

  return receipts.sort((a, b) => {
    const aDate = a.receiptDate || ""
    const bDate = b.receiptDate || ""
    if (!aDate && !bDate) return 0
    if (!aDate) return 1
    if (!bDate) return -1
    return bDate.localeCompare(aDate)
  })
}

export async function getReceiptById(receiptId: string): Promise<Receipt | null> {
  const db = getAdminFirestore()
  const snap = await db.collection(COLLECTION).doc(receiptId).get()
  if (!snap.exists) return null
  return { id: snap.id, ...snap.data() } as Receipt
}

export async function createReceiptDoc(
  data: Omit<Receipt, "id" | "createdAt" | "updatedAt">
): Promise<string> {
  const db = getAdminFirestore()
  const now = new Date().toISOString()
  const ref = await db.collection(COLLECTION).add(
    stripUndefinedDeep({
      ...data,
      createdAt: now,
      updatedAt: now,
    })
  )
  return ref.id
}

export async function createReceiptDocWithId(
  receiptId: string,
  data: Omit<Receipt, "id" | "createdAt" | "updatedAt">
): Promise<string> {
  const db = getAdminFirestore()
  const now = new Date().toISOString()
  await db.collection(COLLECTION).doc(receiptId).create(
    stripUndefinedDeep({
      ...data,
      createdAt: now,
      updatedAt: now,
    })
  )
  return receiptId
}

export async function updateReceiptDoc(
  receiptId: string,
  updates: Record<string, unknown>
): Promise<void> {
  const db = getAdminFirestore()
  const payload: Record<string, unknown> = stripUndefinedDeep({ ...updates })
  if (payload.storeId === null || payload.storeId === "") {
    payload.storeId = admin.firestore.FieldValue.delete()
  }
  await db
    .collection(COLLECTION)
    .doc(receiptId)
    .update({
      ...payload,
      updatedAt: new Date().toISOString(),
    })
}

export async function deleteReceiptDoc(receiptId: string): Promise<void> {
  const db = getAdminFirestore()
  await db.collection(COLLECTION).doc(receiptId).delete()
}

export async function findShoppingReceiptDuplicate(
  userId: string,
  input: {
    storeName: string
    receiptNumber?: string
    receiptDate?: string
    totalOriginalMinor?: number
    importFingerprint?: string
  }
): Promise<Receipt | null> {
  const receipts = await listReceiptsByUser(userId)
  const fingerprint =
    input.importFingerprint ||
    groceryReceiptFingerprint({
      storeName: input.storeName,
      receiptNumber: input.receiptNumber,
      receiptDate: input.receiptDate,
      totalOriginalMinor: input.totalOriginalMinor,
    })
  const store = input.storeName.trim().toLowerCase()
  const number = (input.receiptNumber || "").trim()
  return (
    receipts.find((receipt) => {
      if (!isShoppingReceipt(receipt)) return false
      if (receipt.importFingerprint && receipt.importFingerprint === fingerprint) {
        return true
      }
      return (
        receipt.storeName.trim().toLowerCase() === store &&
        Boolean(number) &&
        receipt.receiptNumber.trim() === number
      )
    }) ?? null
  )
}

export async function listReceiptsByProductForUser(
  userId: string,
  productId: string
): Promise<Receipt[]> {
  const all = await listReceiptsByUser(userId)
  return all.filter((receipt) =>
    receipt.items?.some((item) => item.productId === productId)
  )
}
