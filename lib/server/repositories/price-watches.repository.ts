import "server-only"
import { getAdminFirestore } from "@/lib/server/firebase-admin"
import { stripUndefinedDeep } from "@/lib/utils/firestore-sanitize"
import type { PriceWatch } from "@/lib/types/price-watch"

const COLLECTION = "priceWatches"

export async function listPriceWatchesByUser(ownerId: string): Promise<PriceWatch[]> {
  const db = getAdminFirestore()
  const snapshot = await db.collection(COLLECTION).where("ownerId", "==", ownerId).get()
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as PriceWatch[]
}

export async function getPriceWatchById(watchId: string): Promise<PriceWatch | null> {
  const db = getAdminFirestore()
  const snap = await db.collection(COLLECTION).doc(watchId).get()
  if (!snap.exists) return null
  return { id: snap.id, ...snap.data() } as PriceWatch
}

export async function createPriceWatchDoc(
  data: Omit<PriceWatch, "id" | "createdAt" | "updatedAt">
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

export async function updatePriceWatchDoc(
  watchId: string,
  updates: Record<string, unknown>
): Promise<void> {
  const db = getAdminFirestore()
  await db
    .collection(COLLECTION)
    .doc(watchId)
    .update(
      stripUndefinedDeep({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
    )
}
