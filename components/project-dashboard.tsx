"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { TagService } from "@/lib/services/tag.service"
import { ProjectService } from "@/lib/services/project.service"
import { useAuth } from "@/lib/auth-context"
import type { UserTag } from "@/lib/types/tag"
import { TagChips } from "@/components/tag-chips"

type Overview = {
  ok?: boolean
  error?: string
  tag?: UserTag
  pendingMigration?: boolean
  owned?: Array<Record<string, unknown>>
  planned?: Array<Record<string, unknown>>
  alternatives?: Array<Record<string, unknown>>
  forSale?: Array<Record<string, unknown>>
  budget?: {
    grossUpgradeCost: number
    estimatedResaleProceeds: number
    netUpgradeCost: number
    uncountedAlternativeTotal: number
    labels: { gross: string; resale: string; net: string }
    selectedAlternatives?: Array<Record<string, unknown>>
    assumptions?: string[]
    lines?: Array<Record<string, unknown>>
  }
  pendingStockAlerts?: Array<Record<string, unknown>>
  latestDecisions?: Array<Record<string, unknown>>
  outstandingTasks?: Array<Record<string, unknown>>
  researchTimeline?: Array<Record<string, unknown>>
  receipts?: Array<Record<string, unknown>>
  documents?: Array<Record<string, unknown>>
  currentlyAvailableDeals?: Array<Record<string, unknown>>
  unavailableOffers?: Array<Record<string, unknown>>
}

function money(value: unknown): string {
  return typeof value === "number" ? `£${value.toFixed(2)}` : "—"
}

export default function ProjectDashboard() {
  const { user } = useAuth()
  const getToken = useCallback(
    () => user?.getIdToken() ?? Promise.resolve(null),
    [user]
  )
  const [tags, setTags] = useState<UserTag[]>([])
  const [name, setName] = useState("HomeEntertainment 2027 upgrade")
  const [renameTo, setRenameTo] = useState("")
  const [mergeInto, setMergeInto] = useState("")
  const [overview, setOverview] = useState<Overview | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadTags = useCallback(async () => {
    if (!user) return
    const result = await TagService.list(getToken)
    setTags(result.tags || [])
  }, [user, getToken])

  useEffect(() => {
    void loadTags()
  }, [loadTags])

  const openProject = async (query: string) => {
    setError(null)
    try {
      const result = (await ProjectService.overview(getToken, { q: query })) as Overview
      if (result.ok === false) {
        setOverview(null)
        setError(result.error || "Project not found. Create the tag and assign products first.")
        return
      }
      setOverview(result)
    } catch (err) {
      setOverview(null)
      setError(err instanceof Error ? err.message : "Could not load project")
    }
  }

  const createTag = async () => {
    await TagService.create(getToken, {
      displayName: name,
      description: "Reusable project tag",
    })
    await loadTags()
  }

  const selectedTag = tags.find((tag) => tag.displayName === name || tag.id === overview?.tag?.id)

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Project tags</CardTitle>
          <CardDescription>
            Tags are reusable and user-scoped. Creating a tag does not migrate production notes until you approve that separately.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Tag name" />
            <Button type="button" onClick={() => void createTag()}>
              Create tag
            </Button>
            <Button type="button" variant="outline" onClick={() => void openProject(name)}>
              Open project
            </Button>
          </div>
          {selectedTag && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={renameTo}
                onChange={(e) => setRenameTo(e.target.value)}
                placeholder="Rename selected tag"
                aria-label="Rename tag"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  void TagService.rename(getToken, selectedTag.id!, {
                    displayName: renameTo || selectedTag.displayName,
                  }).then(loadTags)
                }
              >
                Rename
              </Button>
              <select
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={mergeInto}
                onChange={(e) => setMergeInto(e.target.value)}
                aria-label="Merge into tag"
              >
                <option value="">Merge into…</option>
                {tags
                  .filter((tag) => tag.id !== selectedTag.id)
                  .map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.displayName}
                    </option>
                  ))}
              </select>
              <Button
                type="button"
                variant="outline"
                disabled={!mergeInto}
                onClick={() =>
                  void TagService.merge(getToken, selectedTag.id!, mergeInto).then(loadTags)
                }
              >
                Merge
              </Button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <Button
                key={tag.id}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setName(tag.displayName)
                  void openProject(tag.displayName)
                }}
              >
                {tag.displayName}
              </Button>
            ))}
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      {overview?.tag && overview.budget && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{overview.tag.displayName}</CardTitle>
              <CardDescription>
                {overview.pendingMigration
                  ? "Preview from existing project-tag markers. The shared tag has not been created, and production notes have not been migrated."
                  : overview.tag.description || "Project overview"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <div>
                <p className="text-sm text-muted-foreground">{overview.budget.labels.gross}</p>
                <p className="text-2xl font-semibold">£{overview.budget.grossUpgradeCost.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{overview.budget.labels.resale}</p>
                <p className="text-2xl font-semibold">£{overview.budget.estimatedResaleProceeds.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{overview.budget.labels.net}</p>
                <p className="text-2xl font-semibold">£{overview.budget.netUpgradeCost.toFixed(2)}</p>
              </div>
              <p className="sm:col-span-3 text-sm text-muted-foreground">
                Alternative options excluded from the combined total: £
                {overview.budget.uncountedAlternativeTotal.toFixed(2)}. Estimates only.
              </p>
              {(overview.budget.selectedAlternatives || []).length > 0 && (
                <div className="sm:col-span-3 space-y-1 text-sm">
                  <p className="font-medium">Selected alternatives</p>
                  {(overview.budget.selectedAlternatives || []).map((item) => (
                    <p key={String(item.productId)}>
                      {String(item.name)} · {money(item.amount)} · {String(item.offerKind || "unknown").replace(/_/g, " ")} ·{" "}
                      {String(item.reason || "")}
                    </p>
                  ))}
                </div>
              )}
              {(overview.budget.assumptions || []).length > 0 && (
                <div className="sm:col-span-3 space-y-1 text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">Budget assumptions</p>
                  {(overview.budget.assumptions || []).map((assumption) => (
                    <p key={assumption}>{assumption}</p>
                  ))}
                </div>
              )}
              {(overview.budget.lines || []).length > 0 && (
                <div className="sm:col-span-3 space-y-1 text-sm">
                  <p className="font-medium">Budget lines</p>
                  {(overview.budget.lines || []).map((line) => (
                    <p key={String(line.productId)} className="text-muted-foreground">
                      {String(line.name)} · {String(line.role)} · {money(line.amount)} ·{" "}
                      {line.counted ? "counted" : "not counted"} · {String(line.offerKind || "unknown").replace(/_/g, " ")}
                      {line.currentlyAvailablePrice != null
                        ? ` · public available ${money(line.currentlyAvailablePrice)}`
                        : ""}
                    </p>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          {(
            [
              ["Owned", overview.owned],
              ["Planned purchases", overview.planned],
              ["Alternatives", overview.alternatives],
              ["For sale", overview.forSale],
            ] as const
          ).map(([title, rows]) => (
            <Card key={title}>
              <CardHeader>
                <CardTitle className="text-lg">{title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {(rows || []).length === 0 && (
                  <p className="text-sm text-muted-foreground">None tagged yet.</p>
                )}
                {(rows || []).map((row) => (
                  <div key={String(row.id)} className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      {String(row.brand)} {String(row.name)}
                    </span>
                    <span className="text-muted-foreground">
                      Current {money(row.currentPrice)} · Target {money(row.targetPrice)}
                    </span>
                    <TagChips tagIds={row.tagIds as string[]} tags={tags} />
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Currently available deals</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {(overview.currentlyAvailableDeals || []).length === 0 && (
                <p className="text-muted-foreground">No currently available verified deals.</p>
              )}
              {(overview.currentlyAvailableDeals || []).map((row) => {
                const deal = (row.deal || {}) as Record<string, unknown>
                return (
                  <p key={String(row.productId)}>
                    {String(row.name)} · {String(deal.venue || "unknown venue")} ·{" "}
                    {money(deal.priceGbp)} · {String(row.stockLabel || "stock unknown")}
                  </p>
                )
              })}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Unavailable, historical or conditional offers</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {(overview.unavailableOffers || []).length === 0 && (
                <p className="text-muted-foreground">None recorded.</p>
              )}
              {(overview.unavailableOffers || []).map((row, index) => (
                <p key={`${String(row.productId)}-${index}`} className="text-muted-foreground">
                  {String(row.name)} · {String(row.venue)} · {money(row.priceGbp)} ·{" "}
                  {String(row.reason || "not a current deal")} · not a current deal
                </p>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Outstanding tasks</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {(overview.outstandingTasks || []).length === 0 && (
                <p className="text-muted-foreground">None.</p>
              )}
              {(overview.outstandingTasks || []).map((task, index) => (
                <p key={`${String(task.productId)}-${index}`}>{String(task.title)}</p>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Pending stock alerts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {(overview.pendingStockAlerts || []).length === 0 && (
                <p className="text-muted-foreground">None.</p>
              )}
              {(overview.pendingStockAlerts || []).map((watch) => (
                <p key={String(watch.id)}>
                  {watch.title ? `${String(watch.title)} · ` : ""}
                  Target £{String(watch.targetPrice ?? "—")} ·{" "}
                  {watch.kind === "user_requested"
                    ? "user requested a restock notification"
                    : "IWOOT-managed watch"}
                  {watch.source === "notes" ? " · recorded in notes, not an IWOOT-managed watch" : ""}
                </p>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Latest decisions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {(overview.latestDecisions || []).length === 0 && (
                <p className="text-muted-foreground">None recorded yet.</p>
              )}
              {(overview.latestDecisions || []).map((item) => (
                <div key={String(item.id)}>
                  <p className="font-medium">{String(item.title)}</p>
                  <p className="text-muted-foreground">{String(item.preview)}</p>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Documents and invoices</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {(overview.receipts || []).length === 0 && (overview.documents || []).length === 0 && (
                <p className="text-muted-foreground">None linked yet.</p>
              )}
              {(overview.receipts || []).map((receipt) => (
                <p key={String(receipt.id)}>
                  {String(receipt.storeName || "Receipt")} · {String(receipt.receiptNumber || "no number")} ·{" "}
                  {String(receipt.receiptDate || "date unknown")}
                </p>
              ))}
              {(overview.documents || []).map((doc, index) => (
                <p key={`${String(doc.productId)}-${index}`}>
                  {String(doc.mediaCategory || "document")} · {String(doc.description || doc.url || "file")}
                </p>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Research timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {(overview.researchTimeline || []).length === 0 && (
                <p className="text-muted-foreground">None.</p>
              )}
              {(overview.researchTimeline || []).map((item) => (
                <div key={String(item.id)}>
                  <p className="font-medium">{String(item.title)}</p>
                  <p className="text-muted-foreground">
                    {String(item.at)} · {String(item.preview)}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
