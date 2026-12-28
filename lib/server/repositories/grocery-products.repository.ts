import "server-only"
import { getAdminFirestore } from "@/lib/server/firebase-admin"
import type { GroceryProduct } from "@/lib/types/grocery-product"
import { stripUndefinedDeep } from "@/lib/utils/firestore-sanitize"

const COLLECTION = "groceryProducts"

export async function listGroceryProductsByUser(
  userId: string
): Promise<GroceryProduct[]> {
  const db = getAdminFirestore()
  const snapshot = await db.collection(COLLECTION).where("userId", "==", userId).get()
  return snapshot.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  })) as GroceryProduct[]
}

export async function getGroceryProductById(
  productId: string
): Promise<GroceryProduct | null> {
  const db = getAdminFirestore()
  const snap = await db.collection(COLLECTION).doc(productId).get()
  if (!snap.exists) return null
  return { id: snap.id, ...snap.data() } as GroceryProduct
}

export async function findGroceryProductByKey(
  userId: string,
  key: string
): Promise<GroceryProduct | null> {
  const products = await listGroceryProductsByUser(userId)
  return products.find((product) => product.key === key) ?? null
}

export async function createGroceryProductDoc(
  data: Omit<GroceryProduct, "id" | "createdAt" | "updatedAt">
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

export async function updateGroceryProductDoc(
  productId: string,
  updates: Record<string, unknown>
): Promise<void> {
  const db = getAdminFirestore()
  await db
    .collection(COLLECTION)
    .doc(productId)
    .update({
      ...stripUndefinedDeep(updates),
      updatedAt: new Date().toISOString(),
    })
}
