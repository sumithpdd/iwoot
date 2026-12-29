import "server-only"
import { getAdminFirestore } from "@/lib/server/firebase-admin"
import { stripUndefinedDeep } from "@/lib/utils/firestore-sanitize"
import type { UserTag } from "@/lib/types/tag"

const COLLECTION = "tags"

export async function listTagsByUser(ownerId: string): Promise<UserTag[]> {
  const db = getAdminFirestore()
  const snapshot = await db.collection(COLLECTION).where("ownerId", "==", ownerId).get()
  return (snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as UserTag[]).sort((a, b) =>
    a.displayName.localeCompare(b.displayName)
  )
}

export async function getTagById(tagId: string): Promise<UserTag | null> {
  const db = getAdminFirestore()
  const snap = await db.collection(COLLECTION).doc(tagId).get()
  if (!snap.exists) return null
  return { id: snap.id, ...snap.data() } as UserTag
}

export async function createTagDoc(
  data: Omit<UserTag, "id" | "createdAt" | "updatedAt">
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

export async function updateTagDoc(
  tagId: string,
  updates: Record<string, unknown>
): Promise<void> {
  const db = getAdminFirestore()
  await db
    .collection(COLLECTION)
    .doc(tagId)
    .update(
      stripUndefinedDeep({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
    )
}

export async function deleteTagDoc(tagId: string): Promise<void> {
  const db = getAdminFirestore()
  await db.collection(COLLECTION).doc(tagId).delete()
}
