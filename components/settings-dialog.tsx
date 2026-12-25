"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SettingsService } from "@/lib/services/settings.service"
import { SUPPORTED_CURRENCIES } from "@/lib/utils/currency"
import { useToast } from "@/hooks/use-toast"

interface SettingsDialogProps {
  open: boolean
  onClose: () => void
  getToken: () => Promise<string | null>
  homeCurrency: string
  onSaved: (homeCurrency: string) => void
}

export default function SettingsDialog({
  open,
  onClose,
  getToken,
  homeCurrency,
  onSaved,
}: SettingsDialogProps) {
  const { toast } = useToast()
  const [currency, setCurrency] = useState(homeCurrency)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setCurrency(homeCurrency)
  }, [open, homeCurrency])

  const handleSave = async () => {
    setSaving(true)
    try {
      const settings = await SettingsService.updateSettings(getToken, currency)
      onSaved(settings.homeCurrency)
      toast({ title: "Settings saved", description: `Home currency is ${settings.homeCurrency}.` })
      onClose()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Could not save settings"
      toast({ title: "Error", description: msg, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Grocery totals, conversions, and price history use this home currency.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="home-currency">Home currency</Label>
          <Select value={currency} onValueChange={setCurrency}>
            <SelectTrigger id="home-currency">
              <SelectValue placeholder="Currency" />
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
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
