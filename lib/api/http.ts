function parseApiJson(text: string): unknown {
  const trimmed = text.trim()
  if (!trimmed) return undefined
  if (trimmed.startsWith("<")) {
    throw new Error(
      "The server returned a web page instead of JSON. Refresh, or restart the local app if this keeps happening."
    )
  }
  try {
    return JSON.parse(trimmed) as unknown
  } catch {
    throw new Error("The server returned an unreadable response.")
  }
}

export async function apiRequest<T = unknown>(
  getToken: () => Promise<string | null>,
  path: string,
  init?: RequestInit
): Promise<T> {
  const token = await getToken()
  if (!token) {
    throw new Error("Not authenticated")
  }

  const headers = new Headers(init?.headers)
  headers.set("Authorization", `Bearer ${token}`)
  if (init?.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json")
  }

  const res = await fetch(path, { ...init, headers })
  const text = await res.text()

  if (!res.ok) {
    try {
      const parsed = parseApiJson(text) as { error?: string } | undefined
      throw new Error(parsed?.error || text || res.statusText)
    } catch (e) {
      if (e instanceof Error) throw e
      throw new Error(text || res.statusText)
    }
  }

  if (!text || res.status === 204) {
    return undefined as T
  }

  return parseApiJson(text) as T
}

export { parseApiJson }
