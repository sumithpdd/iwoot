import { apiRequest } from "@/lib/api/http"
import type { UserTag } from "@/lib/types/tag"

export class TagService {
  static async list(getToken: () => Promise<string | null>) {
    return apiRequest<{ ok: boolean; tags: UserTag[] }>(getToken, "/api/tags")
  }

  static async create(
    getToken: () => Promise<string | null>,
    body: { displayName: string; colour?: string; description?: string }
  ) {
    return apiRequest(getToken, "/api/tags", {
      method: "POST",
      body: JSON.stringify(body),
    })
  }

  static async assign(
    getToken: () => Promise<string | null>,
    body: {
      tagId: string
      targetType: string
      targetId: string
      action?: "assign" | "remove"
    }
  ) {
    return apiRequest(getToken, "/api/tags/assign", {
      method: "POST",
      body: JSON.stringify(body),
    })
  }

  static async search(getToken: () => Promise<string | null>, query: string) {
    return apiRequest(
      getToken,
      `/api/tags/assign?q=${encodeURIComponent(query)}`
    )
  }

  static async rename(
    getToken: () => Promise<string | null>,
    tagId: string,
    body: { displayName?: string; colour?: string; description?: string }
  ) {
    return apiRequest(getToken, `/api/tags/${encodeURIComponent(tagId)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
  }

  static async merge(
    getToken: () => Promise<string | null>,
    tagId: string,
    mergeIntoTagId: string
  ) {
    return apiRequest(getToken, `/api/tags/${encodeURIComponent(tagId)}`, {
      method: "PATCH",
      body: JSON.stringify({ mergeIntoTagId }),
    })
  }
}
