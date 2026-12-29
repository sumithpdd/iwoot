import { apiRequest } from "@/lib/api/http"

export class ProjectService {
  static async overview(
    getToken: () => Promise<string | null>,
    params: { tagId?: string; q?: string }
  ) {
    const qs = new URLSearchParams()
    if (params.tagId) qs.set("tagId", params.tagId)
    if (params.q) qs.set("q", params.q)
    return apiRequest<Record<string, unknown>>(getToken, `/api/projects?${qs.toString()}`)
  }

  static async priceHistory(getToken: () => Promise<string | null>, productId: string) {
    return apiRequest<Record<string, unknown>>(
      getToken,
      `/api/products/${encodeURIComponent(productId)}/price-research`
    )
  }

  static async watches(getToken: () => Promise<string | null>, productId?: string) {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : ""
    return apiRequest<Record<string, unknown>>(getToken, `/api/price-watches${qs}`)
  }

  static async activity(getToken: () => Promise<string | null>, entityId?: string) {
    const qs = entityId ? `?entityId=${encodeURIComponent(entityId)}` : ""
    return apiRequest<{ ok: boolean; events: Array<Record<string, unknown>> }>(
      getToken,
      `/api/activity${qs}`
    )
  }

  static async reuseCatalogueImage(
    getToken: () => Promise<string | null>,
    targetProductId: string,
    sourceProductId: string
  ) {
    return apiRequest(
      getToken,
      `/api/products/${encodeURIComponent(targetProductId)}/catalogue-image`,
      {
        method: "POST",
        body: JSON.stringify({ sourceProductId }),
      }
    )
  }
}
