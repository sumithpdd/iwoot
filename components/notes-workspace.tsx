"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MarkdownView } from "@/components/markdown-view"
import { NotesService } from "@/lib/services/notes.service"
import { NOTE_TYPES, type NoteType, type StructuredNote } from "@/lib/types/note"
import { useAuth } from "@/lib/auth-context"
import { useToast } from "@/hooks/use-toast"

export function NotesWorkspace({
  entityType,
  entityId,
}: {
  entityType: "product" | "want_basket" | "receipt" | "project"
  entityId: string
}) {
  const { user } = useAuth()
  const { toast } = useToast()
  const getToken = useCallback(
    () => user?.getIdToken() ?? Promise.resolve(null),
    [user]
  )
  const [notes, setNotes] = useState<StructuredNote[]>([])
  const [query, setQuery] = useState("")
  const [filterType, setFilterType] = useState<NoteType | "all">("all")
  const [includeArchived, setIncludeArchived] = useState(false)
  const [order, setOrder] = useState<"asc" | "desc">("desc")
  const [mode, setMode] = useState<"write" | "preview">("write")
  const [fullscreen, setFullscreen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [noteType, setNoteType] = useState<NoteType>("product_research")
  const [eventDate, setEventDate] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [historyNoteId, setHistoryNoteId] = useState<string | null>(null)
  const [history, setHistory] = useState<string[] | null>(null)
  const [revisions, setRevisions] = useState<Array<{ revisionNumber: number; title: string }>>([])

  const load = useCallback(async () => {
    if (!user || !entityId) return
    const result = await NotesService.list(getToken, {
      entityType,
      entityId,
      q: query || undefined,
      noteType: filterType === "all" ? undefined : filterType,
      order,
      includeArchived,
    })
    setNotes(result.notes || [])
  }, [user, entityId, entityType, query, filterType, order, includeArchived, getToken])

  useEffect(() => {
    void load()
  }, [load])

  const completeHistory = useMemo(
    () =>
      notes
        .map(
          (note) =>
            `# ${note.title}\n\n${note.eventDate || "event date unknown"}\n\n${note.bodyMarkdown}`
        )
        .join("\n\n---\n\n"),
    [notes]
  )

  const save = async () => {
    try {
      if (editingId && !editingId.startsWith("legacy:")) {
        await NotesService.update(getToken, editingId, {
          title,
          bodyMarkdown: body,
          noteType,
          eventDate: eventDate || null,
          eventDateUnknown: !eventDate,
        })
      } else {
        await NotesService.create(getToken, {
          title: title || "Research note",
          bodyMarkdown: body,
          entityType,
          entityId,
          noteType,
          eventDate: eventDate || null,
          eventDateUnknown: !eventDate,
        })
      }
      setTitle("")
      setBody("")
      setEditingId(null)
      await load()
    } catch (error) {
      toast({
        title: "Could not save note",
        description: error instanceof Error ? error.message : "Save failed",
        variant: "destructive",
      })
    }
  }

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-50 overflow-y-auto bg-background p-4 sm:p-8"
          : "space-y-4"
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex-1 space-y-1">
          <Label htmlFor="notes-search">Search notes</Label>
          <Input
            id="notes-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search this research history"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as NoteType | "all")}
            aria-label="Filter notes by type"
          >
            <option value="all">All types</option>
            {NOTE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            onClick={() => setIncludeArchived((value) => !value)}
          >
            {includeArchived ? "Hide archived" : "Show archived"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOrder(order === "desc" ? "asc" : "desc")}
          >
            {order === "desc" ? "Newest first" : "Oldest first"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setFullscreen((v) => !v)}>
            {fullscreen ? "Exit full screen" : "Full screen"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void navigator.clipboard.writeText(completeHistory)}
          >
            Copy history
          </Button>
        </div>
      </div>

      <div className="rounded-lg border p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "write" ? "default" : "outline"}
            onClick={() => setMode("write")}
          >
            Write
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "preview" ? "default" : "outline"}
            onClick={() => setMode("preview")}
          >
            Preview
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title"
            aria-label="Note title"
          />
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={noteType}
            onChange={(e) => setNoteType(e.target.value as NoteType)}
            aria-label="Note type"
          >
            {NOTE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <Input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            aria-label="Event date"
          />
        </div>
        {mode === "write" ? (
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={10}
            className="mt-3 min-h-[220px] w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-base leading-relaxed"
            placeholder="Write Markdown: headings, lists, tables, links…"
            aria-label="Note body"
            onInput={(e) => {
              const el = e.currentTarget
              el.style.height = "auto"
              el.style.height = `${Math.max(el.scrollHeight, 220)}px`
            }}
          />
        ) : (
          <div className="mt-3 min-h-[220px] rounded-md border p-3">
            <MarkdownView markdown={body || "_Nothing to preview_"} />
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <Button type="button" onClick={() => void save()}>
            {editingId ? "Save revision" : "Add note"}
          </Button>
          {editingId && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditingId(null)
                setTitle("")
                setBody("")
              }}
            >
              Cancel edit
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {notes.length === 0 && (
          <p className="text-sm text-muted-foreground">No structured notes yet.</p>
        )}
        {notes.map((note) => {
          const open = expanded[note.id || ""] !== false
          return (
            <article key={note.id} className="rounded-lg border p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold">{note.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    {note.noteType.replace(/_/g, " ")} · event{" "}
                    {note.eventDate || "unknown"} · created {note.createdAt || "n/a"} ·{" "}
                    {note.sourceType} · rev {note.revisionNumber}
                    {note.pinned ? " · pinned" : ""}
                    {note.archived ? " · archived" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setExpanded((prev) => ({
                        ...prev,
                        [note.id || ""]: !open,
                      }))
                    }
                  >
                    {open ? "Collapse" : "Expand"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void navigator.clipboard.writeText(note.bodyMarkdown)}
                  >
                    Copy
                  </Button>
                  {!note.id?.startsWith("legacy:") && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingId(note.id || null)
                          setTitle(note.title)
                          setBody(note.bodyMarkdown)
                          setNoteType(note.noteType)
                          setEventDate(note.eventDate || "")
                          setMode("write")
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void NotesService.update(getToken, note.id!, {
                            pinned: !note.pinned,
                          }).then(load)
                        }
                      >
                        {note.pinned ? "Unpin" : "Pin"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void NotesService.update(getToken, note.id!, {
                            archived: !note.archived,
                          }).then(load)
                        }
                      >
                        {note.archived ? "Unarchive" : "Archive"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void NotesService.history(getToken, note.id!).then((result) => {
                            const payload = result as {
                              diffs?: Array<{ bodyDiff: string[] }>
                              revisions?: Array<{ revisionNumber: number; title: string }>
                            }
                            setHistoryNoteId(note.id || null)
                            setRevisions(payload.revisions || [])
                            setHistory(
                              payload.diffs?.flatMap((diff) => diff.bodyDiff) || [
                                "No later revisions",
                              ]
                            )
                          })
                        }
                      >
                        History
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {open && (
                <div className="mt-3">
                  <MarkdownView markdown={note.bodyMarkdown} />
                </div>
              )}
            </article>
          )
        })}
      </div>
      {history && (
        <div className="space-y-2 rounded-md border bg-muted p-3">
          <pre className="overflow-x-auto text-xs">{history.join("\n")}</pre>
          {historyNoteId &&
            revisions.map((revision) => (
              <Button
                key={revision.revisionNumber}
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  void NotesService.restore(getToken, historyNoteId, revision.revisionNumber).then(
                    () => {
                      setHistory(null)
                      setHistoryNoteId(null)
                      return load()
                    }
                  )
                }
              >
                Restore revision {revision.revisionNumber}: {revision.title}
              </Button>
            ))}
        </div>
      )}
    </div>
  )
}
