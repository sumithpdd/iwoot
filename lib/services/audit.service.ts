import { apiRequest } from "@/lib/api/http"

export interface CatalogueAuditSummary {
  noPhotos: number
  externalImages: number
  documentThumbnails: number
  missingInvoices: number
  missingPurchaseDates: number
  unprocessedReceipts: number
  unreconciledReceipts: number
  warrantyGaps: number
  purchaseDateLooksLikeCreatedAt: number
}

export interface CatalogueAuditResult {
  ok: boolean
  dryRun: boolean
  totalProducts: number
  findingCount: number
  summary: CatalogueAuditSummary
  findings: Array<{
    id: string
    entityType: string
    name: string
    issues: string[]
  }>
}

export class AuditService {
  static async getCatalogueAudit(
    getToken: () => Promise<string | null>
  ): Promise<CatalogueAuditResult> {
    return apiRequest<CatalogueAuditResult>(getToken, "/api/audit")
  }
}
