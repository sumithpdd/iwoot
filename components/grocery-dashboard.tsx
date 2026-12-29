"use client"

import { useMemo, useState } from "react"
import { format } from "date-fns"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Receipt } from "@/lib/types/receipt"
import type { AiUsageClient, GroceryOverview } from "@/lib/services/grocery.service"
import { GroceryService } from "@/lib/services/grocery.service"
import { formatAiUsageLine } from "@/lib/utils/ai-usage-format"
import { formatMoney } from "@/lib/utils/currency"
import { GROCERY_CATEGORIES } from "@/lib/utils/grocery-categories"
import type { GroceryHistoryResult, GroceryPeriod } from "@/lib/utils/grocery-history"
import { groceryPriceHistory } from "@/lib/utils/grocery-history"
import { groceryItemDisplayName } from "@/lib/utils/grocery-translate"
import { Edit, Eye, Trash2 } from "lucide-react"
import { ReceiptService } from "@/lib/services/receipt.service"
import { useToast } from "@/hooks/use-toast"
import GroceryReceiptDetail from "@/components/grocery-receipt-detail"
import GroceryThumb from "@/components/grocery-thumb"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

interface GroceryDashboardProps {
  overview: GroceryOverview | null
  homeCurrency: string
  getToken: () => Promise<string | null>
  onEdit: (receipt: Receipt) => void
  onChanged: () => void
  onScan?: () => void
}

export default function GroceryDashboard({
  overview,
  homeCurrency,
  getToken,
  onEdit,
  onChanged,
  onScan,
}: GroceryDashboardProps) {
  const { toast } = useToast()
  const [detail, setDetail] = useState<Receipt | null>(null)
  const [itemQuery, setItemQuery] = useState("")
  const [category, setCategory] = useState("all")
  const [period, setPeriod] = useState<GroceryPeriod>("all")
  const [history, setHistory] = useState<GroceryHistoryResult | null>(null)
  const [ask, setAsk] = useState("What was the price of milk last month?")
  const [answer, setAnswer] = useState("")
  const [askUsage, setAskUsage] = useState<AiUsageClient | null>(null)
  const [busy, setBusy] = useState(false)

  const receipts = useMemo(() => overview?.receipts ?? [], [overview])
  const shops = useMemo(
    () => (overview?.shops ?? []).filter((shop) => shop.visitCount > 0),
    [overview]
  )
  const localHistory = useMemo(
    () =>
      groceryPriceHistory(receipts, {
        query: itemQuery,
        category: category === "all" ? undefined : category,
        period,
        homeCurrency,
      }),
    [receipts, itemQuery, category, period, homeCurrency]
  )

  const loadHistory = async () => {
    setBusy(true)
    try {
      const data = await GroceryService.getHistory(getToken, {
        q: itemQuery,
        category: category === "all" ? undefined : category,
        period,
      })
      setHistory(data)
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not load history"
      toast({ title: "Error", description: msg, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const fillImages = async () => {
    setBusy(true)
    try {
      let remaining = Number.POSITIVE_INFINITY
      for (let step = 0; step < 20; step += 1) {
        const result = await GroceryService.fillMissingImages(getToken, { limit: 6 })
        if (result.remaining === 0 || result.remaining >= remaining || result.processed === 0) {
          remaining = result.remaining
          break
        }
        remaining = result.remaining
      }
      onChanged()
      toast({
        title: remaining === 0 ? "Grocery images updated" : "Grocery image fill paused",
        description:
          remaining === 0
            ? "Catalogue and receipt thumbnails are in place."
            : `${remaining} catalogue products still have no thumbnail.`,
      })
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not update grocery images"
      toast({ title: "Error", description: msg, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const askPrice = async () => {
    setBusy(true)
    try {
      const result = await GroceryService.askPrice(getToken, ask)
      setAnswer(result.answer)
      setAskUsage(result.usage)
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not look up price"
      toast({ title: "Error", description: msg, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (receiptId: string) => {
    if (!confirm("Delete this shopping receipt?")) return
    try {
      await ReceiptService.deleteReceipt(getToken, receiptId)
      onChanged()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Delete failed"
      toast({ title: "Error", description: msg, variant: "destructive" })
    }
  }

  const shownHistory = history ?? localHistory
  const weekTotal = overview?.weekly[0]?.totalHome ?? 0
  const weeklyChart = [...(overview?.weekly ?? [])]
    .reverse()
    .map((week) => ({ name: week.key, total: week.totalHome }))
  const categoryChart = (overview?.categories ?? []).map((row) => ({
    name: row.label,
    total: row.totalHome,
  }))

  return (
    <div className="space-y-6">
      {onScan && (
        <div className="flex justify-end">
          <Button onClick={onScan}>Scan receipt</Button>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>This week</CardTitle>
            <CardDescription>Latest shopping week in {homeCurrency}</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {formatMoney(weekTotal, homeCurrency)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Shopping receipts</CardTitle>
            <CardDescription>Grocery and household trips</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{receipts.length}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Home currency</CardTitle>
            <CardDescription>Change this in Settings</CardDescription>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{homeCurrency}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ask about a grocery price</CardTitle>
          <CardDescription>
            Uses stored receipts. Example: milk last week or last month.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={ask} onChange={(e) => setAsk(e.target.value)} />
            <Button onClick={() => void askPrice()} disabled={busy}>
              Look up
            </Button>
          </div>
          {answer && <p className="text-sm text-gray-700 dark:text-gray-200">{answer}</p>}
          {askUsage && (
            <p className="text-xs text-muted-foreground">{formatAiUsageLine(askUsage)}</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Weekly spend</CardTitle>
            <CardDescription>Converted totals by shopping week</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {weeklyChart.length > 0 && (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weeklyChart}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="total" stroke="#2563eb" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            {(overview?.weekly ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">No shopping receipts yet.</p>
            )}
            {(overview?.weekly ?? []).map((week) => (
              <div key={week.key} className="flex justify-between text-sm">
                <span>{week.label}</span>
                <span className="font-medium">
                  {formatMoney(week.totalHome, homeCurrency)}
                  {week.originalCurrency !== homeCurrency && (
                    <span className="ml-2 text-muted-foreground">
                      {week.totalOriginal.toFixed(2)} {week.originalCurrency}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Category spend</CardTitle>
            <CardDescription>Milk, bread, fruit, and other tracked categories</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {categoryChart.length > 0 && (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChart}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" hide />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="total" fill="#0f766e" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            {(overview?.categories ?? []).map((row) => (
              <div key={row.key} className="flex justify-between text-sm">
                <span className="capitalize">{row.label}</span>
                <span className="font-medium">{formatMoney(row.totalHome, homeCurrency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Item and category history</CardTitle>
          <CardDescription>Original price, discount, FX conversion, and paid total by day</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-4">
            <Input
              value={itemQuery}
              onChange={(e) => setItemQuery(e.target.value)}
              placeholder="Search Mandler, almonds, valnødder, walnuts, nuts…"
            />
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {GROCERY_CATEGORIES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value.replace("_", " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={period} onValueChange={(v) => setPeriod(v as GroceryPeriod)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All time</SelectItem>
                <SelectItem value="this_week">This week</SelectItem>
                <SelectItem value="last_week">Last week</SelectItem>
                <SelectItem value="this_month">This month</SelectItem>
                <SelectItem value="last_month">Last month</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => void loadHistory()} disabled={busy}>
              Refresh history
            </Button>
            <Button variant="outline" onClick={() => void fillImages()} disabled={busy}>
              Add missing images
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-2">Day</th>
                  <th> </th>
                  <th>Item</th>
                  <th>Category</th>
                  <th>Original</th>
                  <th>Paid</th>
                  <th>Discount</th>
                  <th>{homeCurrency}</th>
                  <th>Rate</th>
                </tr>
              </thead>
              <tbody>
                {shownHistory.points.map((point, index) => {
                  const names = groceryItemDisplayName(point.itemName, point.itemNameEn)
                  return (
                  <tr key={`${point.receiptId}-${point.itemName}-${index}`} className="border-b">
                    <td className="py-2">{point.receiptDate.slice(0, 10)}</td>
                    <td className="py-2 pr-2">
                      <GroceryThumb src={point.thumbnailUrl} alt={names.original} />
                    </td>
                    <td>
                      <div>{names.original}</div>
                      {names.english && (
                        <div className="text-muted-foreground">{names.english}</div>
                      )}
                    </td>
                    <td className="capitalize">{point.category.replace("_", " ")}</td>
                    <td>
                      {point.originalPrice.toFixed(2)} {point.originalCurrency}
                    </td>
                    <td>
                      {point.discountedPrice.toFixed(2)} {point.originalCurrency}
                    </td>
                    <td>
                      {point.discountAmount.toFixed(2)} {point.originalCurrency}
                    </td>
                    <td>{formatMoney(point.paidHome, point.homeCurrency)}</td>
                    <td>{point.fxRate.toFixed(5)}</td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
            {shownHistory.points.length === 0 && (
              <p className="py-4 text-sm text-muted-foreground">No matching grocery prices yet.</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Shopping receipts</CardTitle>
          <CardDescription>
            Each receipt keeps the till currency, purchase-day rate, converted total, and discounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {receipts.map((receipt) => (
            <Card key={receipt.id} className="cursor-pointer" onClick={() => setDetail(receipt)}>
              <CardHeader>
                <CardTitle className="text-lg">{receipt.storeName}</CardTitle>
                <CardDescription>
                  {receipt.receiptNumber} · {format(new Date(receipt.receiptDate), "dd MMM yyyy")}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Original total</span>
                  <span>
                    {(receipt.totalOriginal ?? receipt.totalAmount).toFixed(2)}{" "}
                    {receipt.originalCurrency || homeCurrency}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>FX</span>
                  <span>
                    {receipt.fxRate?.toFixed(5) ?? "—"} {receipt.homeCurrency || homeCurrency}/
                    {receipt.originalCurrency || homeCurrency} ({receipt.fxDate || receipt.receiptDate.slice(0, 10)})
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Home total</span>
                  <span>{formatMoney(receipt.totalAmount, receipt.homeCurrency || homeCurrency)}</span>
                </div>
                {(receipt.discountOriginal ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>
                      {receipt.discountOriginal?.toFixed(2)} {receipt.originalCurrency} /{" "}
                      {formatMoney(receipt.discountHome ?? 0, receipt.homeCurrency || homeCurrency)}
                    </span>
                  </div>
                )}
                <p>{receipt.items.length} items</p>
                <div className="flex flex-wrap gap-1">
                  {receipt.items.slice(0, 6).map((item) => (
                    <GroceryThumb
                      key={item.id}
                      src={item.thumbnailUrl}
                      alt={item.nameEn || item.name || "Grocery item"}
                    />
                  ))}
                </div>
                {!receipt.receiptImage && (
                  <p className="text-muted-foreground">Receipt image missing</p>
                )}
                {receipt.receiptImage && (
                  <a
                    href={receipt.receiptImage}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 underline"
                  >
                    Receipt photo
                  </a>
                )}
                <div className="flex gap-2 pt-2" onClick={(e) => e.stopPropagation()}>
                  <Button variant="outline" size="sm" onClick={() => setDetail(receipt)}>
                    <Eye className="mr-2 h-4 w-4" />
                    Details
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => onEdit(receipt)}>
                    <Edit className="mr-2 h-4 w-4" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => receipt.id && void handleDelete(receipt.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </CardContent>
      </Card>

      {shops.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Shops</CardTitle>
            <CardDescription>
              Central shop names, visit counts, and spend. Edit names on the Stores tab.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {shops.map((shop) => (
              <div key={shop.storeId || shop.name} className="flex justify-between border-b py-2">
                <span>
                  {shop.name} · {shop.visitCount} visit{shop.visitCount === 1 ? "" : "s"}
                </span>
                <span>{formatMoney(shop.totalHome, homeCurrency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <GroceryReceiptDetail
        receipt={detail}
        homeCurrency={homeCurrency}
        getToken={getToken}
        onChanged={onChanged}
        onClose={() => setDetail(null)}
        onEdit={(receipt) => {
          setDetail(null)
          onEdit(receipt)
        }}
      />
    </div>
  )
}
