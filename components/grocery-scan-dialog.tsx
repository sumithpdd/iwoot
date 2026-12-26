"use client"

import { useState } from "react"
import type { Receipt } from "@/lib/types/receipt"
import { GroceryService } from "@/lib/services/grocery.service"
import { ReceiptService } from "@/lib/services/receipt.service"
import { useAuth } from "@/lib/auth-context"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useToast } from "@/hooks/use-toast"
import { formatMoney } from "@/lib/utils/currency"
import { groceryItemDisplayName } from "@/lib/utils/grocery-translate"
import { newClientEntityId } from "@/lib/utils/client-entity-id"
import { uploadImagesViaApi } from "@/lib/api/storage-client"
import { formatAiUsageLine } from "@/lib/utils/ai-usage-format"
import type { AiUsageClient } from "@/lib/services/grocery.service"

interface GroceryScanDialogProps {
  open: boolean
  onClose: () => void
  onSaved?: () => void
  homeCurrency: string
}

export default function GroceryScanDialog({
  open,
  onClose,
  onSaved,
  homeCurrency,
}: GroceryScanDialogProps) {
  const { user } = useAuth()
  const { toast } = useToast()
  const getToken = () => user?.getIdToken() ?? Promise.resolve(null)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState("")
  const [draft, setDraft] = useState<Receipt | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [usage, setUsage] = useState<AiUsageClient | null>(null)
  const [status, setStatus] = useState<"idle" | "reading" | "ready" | "failed">("idle")

  const reset = () => {
    setAnswer("")
    setDraft(null)
    setFile(null)
    setUsage(null)
    setStatus("idle")
  }

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0]
    event.target.value = ""
    if (!next) return
    setBusy(true)
    setFile(next)
    setStatus("reading")
    try {
      const result = await GroceryService.scanReceipt(getToken, next)
      setAnswer(result.answer)
      setDraft(result.draft)
      setUsage(result.usage)
      setStatus("ready")
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not read receipt"
      setStatus("failed")
      toast({ title: "Scan failed", description: msg, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  const handleSave = async () => {
    if (!user || !draft) return
    setBusy(true)
    try {
      const entityId = newClientEntityId()
      let receiptImage = draft.receiptImage
      if (file) {
        const [url] = await uploadImagesViaApi(getToken, [file], "receipts", {
          receiptId: entityId,
        })
        receiptImage = url
      }
      await ReceiptService.createReceipt(
        getToken,
        {
          ...draft,
          userId: user.uid,
          receiptImage,
        },
        entityId
      )
      toast({ title: "Saved", description: "Scanned receipt stored with conversions." })
      onSaved?.()
      reset()
      onClose()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not save receipt"
      toast({ title: "Error", description: msg, variant: "destructive" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          reset()
          onClose()
        }
      }}
    >
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-[860px]">
        <DialogHeader>
          <DialogTitle>Scan a shopping receipt</DialogTitle>
          <DialogDescription>
            Upload a till photo. IWOOT reads the items, translates names, and converts prices into{" "}
            {homeCurrency}. ChatGPT, Claude, or Cursor can do the same through MCP.
          </DialogDescription>
        </DialogHeader>
        <Input
          type="file"
          accept="image/*,image/heic,image/heif,.heic"
          onChange={(e) => void handleFile(e)}
          disabled={busy}
        />
        {busy && <p className="text-sm text-muted-foreground">Reading receipt…</p>}
        {status !== "idle" && (
          <p className="text-xs text-muted-foreground">
            Status: {status}
            {usage ? ` · ${formatAiUsageLine(usage)}` : ""}
          </p>
        )}
        {answer && <p className="text-sm">{answer}</p>}
        {draft && draft.items.length > 0 && (
          <div className="space-y-3">
            <div className="text-sm">
              <p className="font-medium">
                {draft.storeName} · {draft.receiptNumber}
              </p>
              <p>
                {(draft.totalOriginal ?? 0).toFixed(2)} {draft.originalCurrency} · FX{" "}
                {draft.fxRate?.toFixed(5)} · {formatMoney(draft.totalAmount, draft.homeCurrency || homeCurrency)}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-2">Item</th>
                    <th>Qty</th>
                    <th>Paid</th>
                    <th>{homeCurrency}</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.items.map((item) => {
                    const names = groceryItemDisplayName(item.name || "", item.nameEn)
                    return (
                      <tr key={item.id} className="border-b">
                        <td className="py-2">
                          <div>{names.original}</div>
                          {names.english && (
                            <div className="text-muted-foreground">{names.english}</div>
                          )}
                        </td>
                        <td>{item.quantity}</td>
                        <td>
                          {item.discountedPrice.toFixed(2)} {draft.originalCurrency}
                        </td>
                        <td>{formatMoney(item.paidHome ?? 0, draft.homeCurrency || homeCurrency)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void handleSave()} disabled={!draft || busy || draft.items.length === 0}>
            Save receipt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
