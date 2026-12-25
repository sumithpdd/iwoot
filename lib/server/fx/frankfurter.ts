import "server-only"

export interface FxQuote {
  from: string
  to: string
  date: string
  rate: number
  source: string
}

/**
 * Historical mid-market rate: home units per 1 original unit.
 * Frankfurter publishes ECB-based daily rates and is free without a key.
 */
export async function fetchFxRate(params: {
  date: string
  from: string
  to: string
}): Promise<FxQuote> {
  const from = params.from.toUpperCase()
  const to = params.to.toUpperCase()
  const date = params.date.slice(0, 10)
  if (from === to) {
    return { from, to, date, rate: 1, source: "identity" }
  }

  const url = `https://api.frankfurter.app/${encodeURIComponent(date)}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  const res = await fetch(url, { cache: "no-store" })
  if (!res.ok) {
    throw new Error(`FX lookup failed (${res.status})`)
  }
  const data = (await res.json()) as {
    date?: string
    rates?: Record<string, number>
  }
  const rate = data.rates?.[to]
  if (typeof rate !== "number" || !(rate > 0)) {
    throw new Error(`No FX rate for ${from}/${to} on ${date}`)
  }
  return {
    from,
    to,
    date: data.date || date,
    rate,
    source: "frankfurter",
  }
}
