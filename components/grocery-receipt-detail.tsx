"use client"

import { format } from "date-fns"
import type { Receipt } from "@/lib/types/receipt"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { formatMoney } from "@/lib/utils/currency"
import { groceryItemDisplayName } from "@/lib/utils/grocery-translate"
import { reconcileReceipt } from "@/lib/utils/receipt-reconciliation"
import { Input } from "@/components/ui/input"
import { ReceiptService } from "@/lib/services/receipt.service"
import { useState } from "react"
import { formatAiUsageLine } from "@/lib/utils/ai-usage-format"
import GroceryThumb from "@/components/grocery-thumb"

interface GroceryReceiptDetailProps {
  receipt: Receipt | null
  homeCurrency: string
  onClose: () => void
  onEdit: (receipt: Receipt) => void
  getToken?: () => Promise<string | null>
  onChanged?: () => void
}

export default function GroceryReceiptDetail({
  receipt,
  homeCurrency,
  onClose,
  onEdit,
  getToken,
  onChanged,
}: GroceryReceiptDetailProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState("")
  if (!receipt) return null
  const currency = receipt.homeCurrency || homeCurrency
  const originalCurrency = receipt.originalCurrency || currency
  const recon = receipt.reconciliation || reconcileReceipt(receipt)

  const saveLine = async (itemId: string) => {
    if (!getToken) return
    const items = receipt.items.map((item) =>
      item.id === itemId ? { ...item, name: draftName || item.name } : item
    )
    await ReceiptService.updateReceipt(getToken, receipt.id!, { items })
    setEditingId(null)
    onChanged?.()
  }

  return (
    <Dialog open={Boolean(receipt)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-[920px]">
        <DialogHeader>
          <DialogTitle>{receipt.storeName}</DialogTitle>
          <DialogDescription>
            {receipt.receiptNumber} · {format(new Date(receipt.receiptDate), "dd MMM yyyy")} ·{" "}
            {receipt.items.length} items
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <div className="rounded-md border p-3 space-y-1">
            <div className="flex justify-between">
              <span>Original total</span>
              <span>
                {(receipt.totalOriginal ?? receipt.totalAmount).toFixed(2)} {originalCurrency}
              </span>
            </div>
            <div className="flex justify-between">
              <span>FX</span>
              <span>
                {receipt.fxRate?.toFixed(5) ?? "—"} {currency}/{originalCurrency} (
                {receipt.fxDate || receipt.receiptDate.slice(0, 10)})
              </span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Home total</span>
              <span>{formatMoney(receipt.totalAmount, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span>Extracted items</span>
              <span>{recon.extractedItemCount}</span>
            </div>
            <div className="flex justify-between">
              <span>Unresolved lines</span>
              <span>{recon.unresolvedCount}</span>
            </div>
            <div className="flex justify-between">
              <span>Reconciliation difference</span>
              <span>
                {recon.differenceOriginal == null
                  ? "unknown"
                  : `${recon.differenceOriginal.toFixed(2)} ${originalCurrency}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Processing</span>
              <span>{recon.processingStatus}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>AI usage</span>
              <span className="text-right">{formatAiUsageLine(receipt.lastAiUsage)}</span>
            </div>
            {(receipt.discountOriginal ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>Discount</span>
                <span>
                  {receipt.discountOriginal?.toFixed(2)} {originalCurrency} /{" "}
                  {formatMoney(receipt.discountHome ?? 0, currency)}
                </span>
              </div>
            )}
            {(receipt.depositOriginal ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>Deposit</span>
                <span>
                  {receipt.depositOriginal?.toFixed(2)} {originalCurrency}
                </span>
              </div>
            )}
            {(receipt.vatOriginal ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>VAT included</span>
                <span>
                  {receipt.vatOriginal?.toFixed(2)} {originalCurrency}
                </span>
              </div>
            )}
            {receipt.paymentMethod && (
              <div className="flex justify-between">
                <span>Payment</span>
                <span>{receipt.paymentMethod}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Receipt image</span>
              <span>
                {receipt.receiptImage || receipt.receiptImageStatus === "uploaded"
                  ? "uploaded"
                  : "missing"}
              </span>
            </div>
          </div>
          <div className="rounded-md border p-3 space-y-2">
            {receipt.storeAddress && <p>{receipt.storeAddress}</p>}
            {receipt.notes && <p className="text-muted-foreground">{receipt.notes}</p>}
            {receipt.receiptImage && (
              <a href={receipt.receiptImage} target="_blank" rel="noreferrer">
                <img
                  src={receipt.receiptImage}
                  alt={`${receipt.storeName} receipt`}
                  className="max-h-56 rounded-md border object-contain"
                />
              </a>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2"> </th>
                <th className="py-2">Item</th>
                <th>Category</th>
                <th>Qty</th>
                <th>Original</th>
                <th>Paid</th>
                <th>Discount</th>
                <th>{currency}</th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((item) => {
                const names = groceryItemDisplayName(item.name || item.productId, item.nameEn)
                const qty = item.quantity || 1
                return (
                  <tr key={item.id} className="border-b align-top">
                    <td className="py-2 pr-2">
                      <GroceryThumb src={item.thumbnailUrl} alt={names.original} />
                    </td>
                    <td className="py-2">
                      {editingId === item.id ? (
                        <div className="flex gap-1">
                          <Input
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            className="h-8"
                          />
                          <Button size="sm" onClick={() => void saveLine(item.id)}>
                            Save
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="text-left"
                          onClick={() => {
                            setEditingId(item.id)
                            setDraftName(item.name || "")
                          }}
                        >
                          <div>{names.original}</div>
                          {names.english && (
                            <div className="text-muted-foreground">{names.english}</div>
                          )}
                        </button>
                      )}
                    </td>
                    <td className="capitalize">{String(item.category || "other").replace("_", " ")}</td>
                    <td>{item.quantityUnknown ? "unknown" : qty}</td>
                    <td>
                      {(item.originalPrice ?? item.discountedPrice).toFixed(2)} {originalCurrency}
                    </td>
                    <td>
                      {item.discountedPrice.toFixed(2)} {originalCurrency}
                    </td>
                    <td>
                      {(item.discountAmount ?? 0).toFixed(2)} {originalCurrency}
                    </td>
                    <td>{formatMoney(item.paidHome ?? 0, currency)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => onEdit(receipt)}>Edit receipt</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
