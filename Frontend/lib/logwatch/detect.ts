import { score, train } from "./forest"

export interface Hit {
  time: number
  ip: string
  method: string
  path: string
  status: number
  bytes: number
  agent: string
  raw: string
}

export interface Visit {
  ip: string
  /** Start of the five-minute window. */
  time: number
  hits: Hit[]
  score: number
  learning: boolean
  flagged: boolean
  title: string
  reasons: string[]
}

export interface Report {
  visits: Visit[]
  threshold: number
  learnedUntil: number
  learnedVisits: number
  hits: number
  skipped: number
}

const WINDOW = 5 * 60_000
const MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec"
const LINE = /^(\S+) \S+ .*?\[(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})\] "(\S+) (\S+)[^"]*" (\d{3}) (\d+|-)(?: "[^"]*" "([^"]*)")?/

/** Reads one line in the "combined" format that Nginx and Apache write. */
export function parseLine(raw: string): Hit | null {
  const m = LINE.exec(raw)
  if (!m) return null
  const month = MONTHS.indexOf(m[3]) / 3
  if (!Number.isInteger(month) || month < 0) return null
  const offset = (Number(m[9]) * 60 + Number(m[10])) * 60_000 * (m[8] === "-" ? -1 : 1)
  return {
    ip: m[1],
    time: Date.UTC(+m[4], month, +m[2], +m[5], +m[6], +m[7]) - offset,
    method: m[11],
    path: m[12],
    status: +m[13],
    bytes: m[14] === "-" ? 0 : +m[14],
    agent: m[15] ?? "",
    raw,
  }
}

const decode = (text: string) => {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "))
  } catch {
    return text
  }
}

/** Characters that ordinary addresses rarely contain but injected code does. */
const oddCharacters = (path: string) => (decode(path).match(/['"<>;()|`\\]|--|\.\.\//g) ?? []).length

/** /order/123 and /order/456 count as the same page. */
const page = (path: string) => path.split("?")[0].replace(/\d+/g, "#").toLowerCase()

interface Feature {
  name: string
  count: (hits: Hit[], known: Set<string>) => number
  reason: (value: number, usual: number) => string
}

const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : more}`
const usually = (n: number) => (n === 0 ? "Visitors normally have none." : `Visitors rarely go above ${n.toLocaleString("en")}.`)

const FEATURES: Feature[] = [
  { name: "requests", count: (h) => h.length, reason: (v, u) => `${many(v, "request")} in five minutes. ${usually(u)}` },
  { name: "refused", count: (h) => h.filter((x) => x.status === 401 || x.status === 403).length, reason: (v, u) => `${many(v, "refused login or page", "refused logins or pages")}. ${usually(u)}` },
  { name: "missing", count: (h) => h.filter((x) => x.status === 404).length, reason: (v, u) => `${many(v, "address", "addresses")} that don't exist. ${usually(u)}` },
  { name: "unseen", count: (h, known) => new Set(h.map((x) => page(x.path)).filter((p) => !known.has(p))).size, reason: (v) => `${many(v, "page")} nobody asked for while it was learning.` },
  { name: "odd", count: (h) => Math.max(...h.map((x) => oddCharacters(x.path))), reason: (v, u) => `An address with ${many(v, "quote, bracket or other code character", "quotes, brackets and other code characters")}. ${usually(u)}` },
  { name: "errors", count: (h) => h.filter((x) => x.status >= 500).length, reason: (v, u) => `${many(v, "server error")}. ${usually(u)}` },
  { name: "megabytes", count: (h) => Math.round(h.reduce((sum, x) => sum + x.bytes, 0) / 1e5) / 10, reason: (v, u) => `${v.toLocaleString("en")} MB downloaded. ${usually(u)}` },
]

const title = (top: string) =>
  ({
    refused: "Looks like password guessing",
    missing: "Looks like a search for private files",
    unseen: "Asked for pages nobody else uses",
    odd: "Looks like an injection attempt",
    errors: "Something this visitor does breaks the server",
    megabytes: "Took far more data than usual",
    requests: "Far more requests than usual",
  })[top] ?? "Unusual visitor"

const quantile = (values: number[], q: number) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
}

export const MIN_VISITS = 30

/**
 * Learns what visitors normally do from the first part of a log, then scores the rest.
 * It is never told what an attack looks like.
 */
export function analyse(text: string, learn = 0.4): Report {
  const lines = text.split(/\r?\n/).filter(Boolean)
  const hits = lines.map(parseLine).filter((hit): hit is Hit => hit !== null).sort((a, b) => a.time - b.time)
  if (!hits.length) throw new Error("No line in this file looks like an Nginx or Apache access log.")

  const first = hits[0].time
  const last = hits[hits.length - 1].time
  const learnedUntil = first + Math.ceil(((last - first) * learn) / WINDOW) * WINDOW
  const groups = new Map<string, Hit[]>()
  for (const hit of hits) {
    const key = `${Math.floor((hit.time - first) / WINDOW)} ${hit.ip}`
    groups.set(key, [...(groups.get(key) ?? []), hit])
  }

  const known = new Set(hits.filter((hit) => hit.time < learnedUntil).map((hit) => page(hit.path)))
  const rows = [...groups].map(([key, group]) => ({
    hits: group,
    time: first + Number(key.split(" ")[0]) * WINDOW,
    counts: FEATURES.map((feature) => feature.count(group, known)),
  }))
  // Counts are compared on a log scale: 1 to 2 matters as much as 10 to 20.
  const scale = (counts: number[]) => counts.map((n) => Math.log2(1 + n))
  const normal = rows.filter((row) => row.time < learnedUntil)
  if (normal.length < MIN_VISITS) throw new Error(`There are too few visits to learn from. A log with at least ${Math.ceil(MIN_VISITS / learn)} visits works.`)

  const forest = train(normal.map((row) => scale(row.counts)))
  const learnedScores = normal.map((row) => score(forest, scale(row.counts)))
  const threshold = Math.max(...learnedScores) + 0.02
  const usual = FEATURES.map((_, i) => quantile(normal.map((row) => row.counts[i]), 0.99))

  const visits = rows.map((row): Visit => {
    const value = score(forest, scale(row.counts))
    const learning = row.time < learnedUntil
    const beyond = FEATURES.map((feature, i) => ({
      feature,
      count: row.counts[i],
      usual: usual[i],
      by: Math.log2(1 + row.counts[i]) - Math.log2(1 + usual[i]),
    }))
      .filter((x) => x.by > 0.3)
      .sort((a, b) => b.by - a.by)
    const flagged = !learning && value > threshold && beyond.length > 0
    return {
      ip: row.hits[0].ip,
      time: row.time,
      hits: row.hits,
      score: value,
      learning,
      flagged,
      title: flagged ? title(beyond.find((x) => x.feature.name !== "unseen" && x.feature.name !== "requests")?.feature.name ?? beyond[0].feature.name) : "",
      reasons: flagged ? beyond.slice(0, 3).map((x) => x.feature.reason(x.count, x.usual)) : [],
    }
  })
  return { visits, threshold, learnedUntil, learnedVisits: normal.length, hits: hits.length, skipped: lines.length - hits.length }
}
