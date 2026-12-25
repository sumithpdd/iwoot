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

interface GroceryReceiptDetailProps {
  receipt: Receipt | null
  homeCurrency: string
  onClose: () => void
  onEdit: (receipt: Receipt) => void
}

export default function GroceryReceiptDetail({
  receipt,
  homeCurrency,
  onClose,
  onEdit,
}: GroceryReceiptDetailProps) {
  if (!receipt) return null
  const currency = receipt.homeCurrency || homeCurrency
  const originalCurrency = receipt.originalCurrency || currency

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
            {(receipt.discountOriginal ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>Discount</span>
                <span>
                  {receipt.discountOriginal?.toFixed(2)} {originalCurrency} /{" "}
                  {formatMoney(receipt.discountHome ?? 0, currency)}
                </span>
              </div>
            )}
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
                    <td className="py-2">
                      <div>{names.original}</div>
                      {names.english && (
                        <div className="text-muted-foreground">{names.english}</div>
                      )}
                    </td>
                    <td className="capitalize">{String(item.category || "other").replace("_", " ")}</td>
                    <td>{qty}</td>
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
