import { apiRequest } from "@/lib/api/http"
import type { UserSettings } from "@/lib/types/user-settings"
import { validateUserSettingsUpdate } from "@/lib/validators/user-settings.validator"

export class SettingsService {
  static async getSettings(
    getToken: () => Promise<string | null>
  ): Promise<UserSettings> {
    return apiRequest<UserSettings>(getToken, "/api/settings")
  }

  static async updateSettings(
    getToken: () => Promise<string | null>,
    homeCurrency: string
  ): Promise<UserSettings> {
    const validation = validateUserSettingsUpdate({ homeCurrency })
    if (!validation.valid) {
      throw new Error(validation.errors.join(", "))
    }
    return apiRequest<UserSettings>(getToken, "/api/settings", {
      method: "PATCH",
      body: JSON.stringify({ homeCurrency }),
    })
  }
}
