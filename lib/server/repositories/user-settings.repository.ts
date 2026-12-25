import { getAdminFirestore } from "@/lib/server/firebase-admin"
import { stripUndefinedDeep } from "@/lib/utils/firestore-sanitize"
import {
  DEFAULT_HOME_CURRENCY,
  USER_SETTINGS_SCHEMA_VERSION,
  type UserSettings,
} from "@/lib/types/user-settings"

const COLLECTION = "userSettings"

export async function getUserSettings(userId: string): Promise<UserSettings> {
  const db = getAdminFirestore()
  const snap = await db.collection(COLLECTION).doc(userId).get()
  if (!snap.exists) {
    return {
      userId,
      homeCurrency: DEFAULT_HOME_CURRENCY,
      schemaVersion: USER_SETTINGS_SCHEMA_VERSION,
    }
  }
  const data = snap.data() as Partial<UserSettings>
  return {
    userId,
    homeCurrency: data.homeCurrency || DEFAULT_HOME_CURRENCY,
    schemaVersion: data.schemaVersion || USER_SETTINGS_SCHEMA_VERSION,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  }
}

export async function upsertUserSettings(
  userId: string,
  patch: { homeCurrency: string }
): Promise<UserSettings> {
  const db = getAdminFirestore()
  const now = new Date().toISOString()
  const existing = await db.collection(COLLECTION).doc(userId).get()
  const payload = stripUndefinedDeep({
    userId,
    homeCurrency: patch.homeCurrency,
    schemaVersion: USER_SETTINGS_SCHEMA_VERSION,
    createdAt: existing.exists ? existing.data()?.createdAt || now : now,
    updatedAt: now,
  })
  await db.collection(COLLECTION).doc(userId).set(payload, { merge: true })
  return getUserSettings(userId)
}
