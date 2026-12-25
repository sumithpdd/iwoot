"use client"

import { format } from "date-fns"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import type { StoreInsight } from "@/lib/utils/store-visits"
import { formatMoney } from "@/lib/utils/currency"
import type { Store } from "@/lib/types/store"

interface StoreInsightsProps {
  insights: StoreInsight[]
  homeCurrency: string
  stores: Store[]
  onEdit: (store: Store) => void
}

export default function StoreInsights({
  insights,
  homeCurrency,
  stores,
  onEdit,
}: StoreInsightsProps) {
  const visited = insights.filter((shop) => shop.visitCount > 0)
  if (visited.length === 0) return null

  return (
    <div className="space-y-4">
      {visited.map((shop) => {
        const store = stores.find((s) => s.id === shop.storeId) || stores.find((s) => s.name === shop.name)
        const chart = [...shop.visits]
          .reverse()
          .map((visit) => ({
            date: visit.receiptDate.slice(0, 10),
            total: visit.totalHome,
          }))
        return (
          <Card key={`${shop.storeId || shop.name}`}>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle>{shop.name}</CardTitle>
                <CardDescription>
                  {shop.visitCount} visit{shop.visitCount === 1 ? "" : "s"}
                  {shop.lastVisit ? ` · last ${format(new Date(shop.lastVisit), "dd MMM yyyy")}` : ""}
                  {shop.address ? ` · ${shop.address}` : ""}
                </CardDescription>
              </div>
              {store && (
                <Button variant="outline" size="sm" onClick={() => onEdit(store)}>
                  Edit shop
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm">
                Spend {formatMoney(shop.totalHome, homeCurrency)}
              </p>
              {chart.length > 0 && (
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="total" fill="#0f766e" name={homeCurrency} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="space-y-2 text-sm">
                {shop.visits.map((visit) => (
                  <div key={visit.receiptId || visit.receiptNumber} className="flex justify-between border-b py-1">
                    <span>
                      {format(new Date(visit.receiptDate), "dd MMM yyyy")} · {visit.receiptNumber} ·{" "}
                      {visit.itemCount} items
                    </span>
                    <span>
                      {visit.totalOriginal.toFixed(2)} {visit.originalCurrency} ·{" "}
                      {formatMoney(visit.totalHome, homeCurrency)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
