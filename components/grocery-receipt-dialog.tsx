"use client"

import { useEffect, useState } from "react"
import { Receipt, ReceiptItem } from "@/lib/types/receipt"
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
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { Plus, Trash2 } from "lucide-react"
import { GROCERY_CATEGORIES } from "@/lib/utils/grocery-categories"
import { SUPPORTED_CURRENCIES } from "@/lib/utils/currency"
import { newClientEntityId } from "@/lib/utils/client-entity-id"
import { uploadImagesViaApi } from "@/lib/api/storage-client"

interface GroceryReceiptDialogProps {
  open: boolean
  onClose: () => void
  onSaved?: () => void
  receipt?: Receipt | null
  homeCurrency: string
}

function emptyItem(): ReceiptItem {
  return {
    id: newClientEntityId(),
    productId: "",
    name: "",
    category: "other",
    quantity: 1,
    originalPrice: 0,
    discountedPrice: 0,
  }
}

export default function GroceryReceiptDialog({
  open,
  onClose,
  onSaved,
  receipt,
  homeCurrency,
}: GroceryReceiptDialogProps) {
  const { user } = useAuth()
  const { toast } = useToast()
  const getToken = () => user?.getIdToken() ?? Promise.resolve(null)

  const [receiptNumber, setReceiptNumber] = useState("")
  const [storeName, setStoreName] = useState("")
  const [receiptDate, setReceiptDate] = useState("")
  const [kind, setKind] = useState<"grocery" | "household">("grocery")
  const [originalCurrency, setOriginalCurrency] = useState("DKK")
  const [notes, setNotes] = useState("")
  const [items, setItems] = useState<ReceiptItem[]>([emptyItem()])
  const [receiptImageUrl, setReceiptImageUrl] = useState("")
  const [saving, setSaving] = useState(false)
  const [entityId, setEntityId] = useState(newClientEntityId())

  useEffect(() => {
    if (!open) return
    setReceiptNumber(receipt?.receiptNumber || "")
    setStoreName(receipt?.storeName || "")
    setReceiptDate((receipt?.receiptDate || new Date().toISOString()).slice(0, 10))
    setKind(receipt?.kind === "household" ? "household" : "grocery")
    setOriginalCurrency(receipt?.originalCurrency || "DKK")
    setNotes(receipt?.notes || "")
    setItems(receipt?.items?.length ? receipt.items : [emptyItem()])
    setReceiptImageUrl(receipt?.receiptImage || "")
    setEntityId(receipt?.id || newClientEntityId())
  }, [open, receipt])

  const updateItem = (id: string, patch: Partial<ReceiptItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const handleImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file || !user) return
    try {
      const [url] = await uploadImagesViaApi(getToken, [file], "receipts", {
        receiptId: entityId,
      })
      setReceiptImageUrl(url)
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Upload failed"
      toast({ title: "Upload failed", description: msg, variant: "destructive" })
    }
  }

  const handleSave = async () => {
    if (!user) return
    setSaving(true)
    try {
      const payload = {
        receiptNumber,
        storeName,
        receiptDate,
        kind,
        originalCurrency,
        homeCurrency,
        notes: notes.trim() || undefined,
        receiptImage: receiptImageUrl || undefined,
        userId: user.uid,
        totalAmount: 0,
        totalOriginal: items.reduce(
          (sum, item) => sum + item.discountedPrice * item.quantity,
          0
        ),
        items: items.map((item) => ({
          ...item,
          originalPrice: item.originalPrice ?? item.discountedPrice,
        })),
      }
      if (receipt?.id) {
        await ReceiptService.updateReceipt(getToken, receipt.id, payload)
      } else {
        await ReceiptService.createReceipt(getToken, payload, entityId)
      }
      toast({ title: "Saved", description: "Shopping receipt stored with FX conversion." })
      onSaved?.()
      onClose()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Failed to save receipt"
      toast({ title: "Error", description: msg, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-[900px]">
        <DialogHeader>
          <DialogTitle>{receipt ? "Edit shopping receipt" : "Add shopping receipt"}</DialogTitle>
          <DialogDescription>
            Track original prices, discounts, FX, and {homeCurrency} totals for the day of purchase.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Receipt number</Label>
            <Input value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} />
          </div>
          <div>
            <Label>Store</Label>
            <Input value={storeName} onChange={(e) => setStoreName(e.target.value)} />
          </div>
          <div>
            <Label>Date</Label>
            <Input type="date" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} />
          </div>
          <div>
            <Label>Kind</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as "grocery" | "household")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="grocery">Grocery</SelectItem>
                <SelectItem value="household">Household</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Original currency</Label>
            <Select value={originalCurrency} onValueChange={setOriginalCurrency}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORTED_CURRENCIES.map((code) => (
                  <SelectItem key={code} value={code}>
                    {code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Receipt photo</Label>
            <Input type="file" accept="image/*" onChange={(e) => void handleImage(e)} />
          </div>
        </div>
        <div>
          <Label>Notes</Label>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="grid gap-2 rounded-md border p-3 sm:grid-cols-6">
              <Input
                className="sm:col-span-2"
                placeholder="Original till name"
                value={item.name || ""}
                onChange={(e) => updateItem(item.id, { name: e.target.value })}
              />
              <Input
                className="sm:col-span-2"
                placeholder="English name"
                value={item.nameEn || ""}
                onChange={(e) => updateItem(item.id, { nameEn: e.target.value })}
              />
              <Select
                value={item.category || "other"}
                onValueChange={(v) => updateItem(item.id, { category: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GROCERY_CATEGORIES.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                min={1}
                value={item.quantity}
                onChange={(e) => updateItem(item.id, { quantity: Number(e.target.value) || 1 })}
              />
              <Input
                type="number"
                step="0.01"
                placeholder="Original"
                value={item.originalPrice ?? 0}
                onChange={(e) => updateItem(item.id, { originalPrice: Number(e.target.value) || 0 })}
              />
              <div className="flex gap-2">
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Paid"
                  value={item.discountedPrice}
                  onChange={(e) =>
                    updateItem(item.id, { discountedPrice: Number(e.target.value) || 0 })
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setItems((current) => current.filter((row) => row.id !== item.id))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => setItems((current) => [...current, emptyItem()])}>
            <Plus className="mr-2 h-4 w-4" />
            Add item
          </Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : "Save receipt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
