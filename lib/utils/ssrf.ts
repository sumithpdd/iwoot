/**
 * Block obvious SSRF targets when the server fetches remote media URLs.
 */

import { isAbsoluteUrl } from "@/lib/utils/http-url"

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
])

function isPrivateIpv4(hostname: string): boolean {
  const m = hostname.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return false
  const a = Number(m[1])
  const b = Number(m[2])
  if (a === 10) return true
  if (a === 127) return true
  if (a === 0) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  return false
}

export function assertSafeRemoteUrl(raw: string): URL {
  if (!isAbsoluteUrl(raw) && !raw.startsWith("data:")) {
    throw new Error("URL must be https or data:")
  }
  if (raw.startsWith("data:")) {
    throw new Error("data: URLs are handled separately")
  }
  const url = new URL(raw)
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http(s) remote URLs are allowed")
  }
  const host = url.hostname.toLowerCase()
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("Remote host is not allowed")
  }
  if (isPrivateIpv4(host) || host === "::1" || host.startsWith("[")) {
    throw new Error("Private network hosts are not allowed")
  }
  return url
}
