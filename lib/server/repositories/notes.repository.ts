import "server-only"
import { getAdminFirestore } from "@/lib/server/firebase-admin"
import { stripUndefinedDeep } from "@/lib/utils/firestore-sanitize"
import type { ActivityEvent, NoteRevision, StructuredNote } from "@/lib/types/note"

const NOTES = "notes"
const REVISIONS = "noteRevisions"
const ACTIVITY = "activityEvents"

export async function listNotesByUser(ownerId: string): Promise<StructuredNote[]> {
  const db = getAdminFirestore()
  const snapshot = await db.collection(NOTES).where("ownerId", "==", ownerId).get()
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as StructuredNote[]
}

export async function getNoteById(noteId: string): Promise<StructuredNote | null> {
  const db = getAdminFirestore()
  const snap = await db.collection(NOTES).doc(noteId).get()
  if (!snap.exists) return null
  return { id: snap.id, ...snap.data() } as StructuredNote
}

export async function createNoteDoc(
  data: Omit<StructuredNote, "id" | "createdAt" | "updatedAt">
): Promise<string> {
  const db = getAdminFirestore()
  const now = new Date().toISOString()
  const ref = await db.collection(NOTES).add(
    stripUndefinedDeep({
      ...data,
      createdAt: now,
      updatedAt: now,
    })
  )
  return ref.id
}

export async function updateNoteDoc(
  noteId: string,
  updates: Record<string, unknown>
): Promise<void> {
  const db = getAdminFirestore()
  await db
    .collection(NOTES)
    .doc(noteId)
    .update(
      stripUndefinedDeep({
        ...updates,
        updatedAt: new Date().toISOString(),
      })
    )
}

export async function listNoteRevisions(
  ownerId: string,
  noteId: string
): Promise<NoteRevision[]> {
  const db = getAdminFirestore()
  const snapshot = await db
    .collection(REVISIONS)
    .where("ownerId", "==", ownerId)
    .where("noteId", "==", noteId)
    .get()
  return (snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as NoteRevision[]).sort(
    (a, b) => b.revisionNumber - a.revisionNumber
  )
}

export async function createNoteRevisionDoc(
  data: Omit<NoteRevision, "id">
): Promise<string> {
  const db = getAdminFirestore()
  const ref = await db.collection(REVISIONS).add(stripUndefinedDeep(data))
  return ref.id
}

export async function createActivityEventDoc(
  data: Omit<ActivityEvent, "id">
): Promise<string> {
  const db = getAdminFirestore()
  const ref = await db.collection(ACTIVITY).add(stripUndefinedDeep(data))
  return ref.id
}

export async function listActivityEventsByUser(
  ownerId: string
): Promise<ActivityEvent[]> {
  const db = getAdminFirestore()
  const snapshot = await db.collection(ACTIVITY).where("ownerId", "==", ownerId).get()
  return (snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as ActivityEvent[]).sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  )
}
