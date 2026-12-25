export const USER_SETTINGS_SCHEMA_VERSION = 1
export const DEFAULT_HOME_CURRENCY = "GBP"

export interface UserSettings {
  userId: string
  homeCurrency: string
  schemaVersion: number
  createdAt?: string
  updatedAt?: string
}
