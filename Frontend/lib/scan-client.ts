import type { ScanConfig } from "@/components/ui/scan-type-selector"

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "/api"

const SCAN_TYPES = {
  url: ["url"],
  repository: ["repository"],
  deep: ["url", "files", "headers", "owasp"],
}

const storageKey = (scanId: string) => `threatpeek-scan-${scanId}`

/** Saves the scan request and returns the page that runs it. */
export function prepareScan({ scanType, url, repositoryUrl, options }: ScanConfig): string {
  const scanId = crypto.randomUUID()
  const target = scanType === "repository" ? { repositoryUrl } : { url }
  const request = { ...target, scanTypes: SCAN_TYPES[scanType], options }
  sessionStorage.setItem(storageKey(scanId), JSON.stringify({ request }))

  const params = new URLSearchParams({ scanId, scanType })
  if (target.url) params.set("url", target.url)
  if (target.repositoryUrl) params.set("repositoryUrl", target.repositoryUrl)
  return `/scan?${params}`
}

/** Runs a prepared scan, or returns its saved result if it already ran in this tab. */
export async function runScan(scanId: string, onProgress: (scan: any) => void, signal: AbortSignal): Promise<any> {
  const saved = JSON.parse(sessionStorage.getItem(storageKey(scanId)) ?? "null")
  if (saved?.result) return saved.result
  if (!saved) throw new Error("This scan is only available in the tab that started it. Please run it again.")

  const response = await fetch(`${API_BASE}/enhanced-scan/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(saved.request),
    signal,
  })
  if (!response.ok || !response.body) {
    const problem = await response.json().catch(() => null)
    throw new Error(problem?.error || "The scanner could not be reached. Please try again.")
  }

  // One JSON object per line: progress updates, then the finished scan.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ""
  while (true) {
    const { done, value } = await reader.read()
    if (done) throw new Error("The scan stopped before it finished. Please try again.")
    buffer += value
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      const scan = JSON.parse(line)
      if (!scan.finished) {
        onProgress(scan)
        continue
      }
      // A scan that could not run must never look like a clean result.
      if (scan.status === "failed") {
        throw new Error(scan.errors?.[0]?.error || "The scan could not reach this address.")
      }
      try {
        sessionStorage.setItem(storageKey(scanId), JSON.stringify({ result: scan }))
      } catch {
        // Too big to save: the result still shows, but a refresh runs the scan again.
      }
      return scan
    }
  }
}
