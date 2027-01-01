"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { analyse, type Report, type Visit } from "@/lib/logwatch/detect"
import { sampleLog } from "@/lib/logwatch/sample"
import { cn } from "@/lib/utils"

const PLAY_MS = 14_000
const W = 1000
const H = 330
const PAD = { left: 8, right: 8, top: 26, bottom: 30 }

/** SVG text shrinks with the chart, so phones get a larger size. */
const label = "text-[14px] max-sm:text-[30px]"

const clock = (time: number) => new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })

export default function LogWatchPage() {
  const [report, setReport] = useState<Report | null>(null)
  const [source, setSource] = useState("")
  const [error, setError] = useState("")
  const [now, setNow] = useState(0)
  const [open, setOpen] = useState<Visit | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const frame = useRef(0)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function start(text: string, name: string) {
    cancelAnimationFrame(frame.current)
    setError("")
    setOpen(null)
    try {
      const next = analyse(text)
      setReport(next)
      setSource(name)
      const first = next.visits[0].time
      const last = Math.max(...next.visits.map((visit) => visit.time)) + 1
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setNow(last)
      const began = performance.now()
      const tick = (at: number) => {
        const done = Math.min(1, (at - began) / PLAY_MS)
        setNow(first + done * (last - first))
        if (done < 1) frame.current = requestAnimationFrame(tick)
      }
      setNow(first)
      frame.current = requestAnimationFrame(tick)
    } catch (problem) {
      setReport(null)
      setError(problem instanceof Error ? problem.message : "This file can't be read.")
    }
  }

  const alarms = useMemo(() => {
    const byVisitor = new Map<string, Visit>()
    for (const visit of report?.visits ?? []) {
      if (!visit.flagged || visit.time > now) continue
      const known = byVisitor.get(visit.ip)
      if (!known || visit.score > known.score) byVisitor.set(visit.ip, visit)
    }
    return [...byVisitor.values()].sort((a, b) => b.time - a.time)
  }, [report, now])

  const learning = report && now < report.learnedUntil
  const seen = report?.visits.filter((visit) => visit.time <= now).length ?? 0

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6">
      <h1 className="text-4xl font-semibold tracking-tight">Who doesn&apos;t behave like a visitor?</h1>
      <p className="mt-3 max-w-[64ch] text-lg text-muted-foreground">
        LogWatch learns what normal traffic looks like from the first part of your server&apos;s log. Then it points out visitors
        who act differently, and says why. The log stays in your browser.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button onClick={() => start(sampleLog(), "a coffee shop's log")}>{source === "a coffee shop's log" ? "Play the sample again" : "Play the sample log"}</Button>
        <Button variant="outline" onClick={() => input.current?.click()}>Open your own access.log</Button>
        <input
          ref={input}
          type="file"
          accept=".log,.txt,text/plain"
          aria-label="Choose an access log"
          className="sr-only"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (!file) return
            if (file.size > 30e6) return setError("This log is too large. Up to 30 MB works.")
            start(await file.text(), file.name)
          }}
        />
        <span className="text-sm text-muted-foreground">Nginx and Apache logs work. The sample is made up.</span>
      </div>
      {error && <p role="alert" className="mt-4 font-medium text-destructive">{error}</p>}

      <section className="mt-8 rounded-xl bg-foreground p-4 text-background sm:p-6" aria-label="Visitors over time">
        <div className="flex min-h-12 flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="text-xl font-semibold" aria-live="polite">
            {!report ? "Each dot will be one visitor" : learning ? "Learning what normal looks like" : alarms.length ? `${alarms.length} ${alarms.length === 1 ? "visitor stands" : "visitors stand"} out` : "Watching. Nothing unusual yet"}
          </p>
          {report && <p className="font-mono text-sm tabular-nums text-white/70">{clock(now)}, {seen.toLocaleString("en")} visits</p>}
        </div>
        <Chart report={report} now={now} open={open} onOpen={setOpen} />
      </section>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ul className="space-y-3">
          {alarms.map((visit) => (
            <li key={visit.ip} className="animate-in fade-in slide-in-from-top-2 duration-500 motion-reduce:animate-none">
              <button
                onClick={() => setOpen(visit)}
                aria-pressed={open === visit}
                className="w-full rounded-xl border bg-card p-4 text-left hover:border-destructive aria-pressed:border-destructive aria-pressed:ring-1 aria-pressed:ring-destructive"
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <strong className="font-semibold text-destructive">{visit.title}</strong>
                  <span className="font-mono text-sm text-muted-foreground">{visit.ip}, {clock(visit.time)}</span>
                </span>
                {visit.reasons.map((reason) => <span key={reason} className="mt-1.5 block text-sm">{reason}</span>)}
              </button>
            </li>
          ))}
          {report && !learning && !alarms.length && <li className="text-muted-foreground">Nobody stands out so far.</li>}
        </ul>
        {open ? (
          <section aria-label={`Requests from ${open.ip}`}>
            <h2 className="font-semibold">What {open.ip} asked for</h2>
            <ol className="mt-3 max-h-96 overflow-auto rounded-lg bg-foreground p-4 font-mono text-xs leading-6 text-background">
              {open.hits.slice(0, 200).map((hit, i) => (
                <li key={i} className="whitespace-nowrap">
                  <span className={cn("mr-3", hit.status >= 400 ? "text-[#ff8f9c]" : "text-white/60")}>{hit.status}</span>
                  {hit.method} {hit.path}
                </li>
              ))}
            </ol>
          </section>
        ) : (
          report && alarms.length > 0 && <p className="text-muted-foreground">Choose a visitor to read their requests.</p>
        )}
      </div>

      {report && (
        <p className="mt-10 max-w-[75ch] border-t pt-6 text-sm text-muted-foreground">
          It learned from {report.learnedVisits.toLocaleString("en")} visits before {clock(report.learnedUntil)}, and was never told what an attack looks
          like. The method is an isolation forest: visitors that random questions single out quickly are unusual. An attack that was
          already going on while it was learning would look normal to it.
          {report.skipped > 0 && ` ${report.skipped.toLocaleString("en")} lines could not be read and were left out.`}
        </p>
      )}
    </main>
  )
}

function Chart({ report, now, open, onOpen }: { report: Report | null; now: number; open: Visit | null; onOpen: (visit: Visit) => void }) {
  if (!report) {
    return (
      <div className="mt-4 flex h-52 items-center justify-center rounded-lg border border-dashed border-white/25 text-white/60 sm:h-72">
        <p className="max-w-[36ch] text-center">The further up a dot is, the stranger the visitor.</p>
      </div>
    )
  }
  const first = report.visits[0].time
  const last = Math.max(...report.visits.map((visit) => visit.time))
  const scores = report.visits.map((visit) => visit.score)
  const low = Math.min(...scores) - 0.01
  const high = Math.max(...scores, report.threshold + 0.05) + 0.02
  const x = (time: number) => PAD.left + ((time - first) / (last - first || 1)) * (W - PAD.left - PAD.right)
  const y = (score: number) => H - PAD.bottom - ((score - low) / (high - low)) * (H - PAD.top - PAD.bottom)
  // Dots in one five-minute window are spread out a little, always in the same way.
  const spread = (visit: Visit) => x(visit.time + ((visit.hits[0].time - first) % 300_000))
  const border = x(report.learnedUntil)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-auto w-full" role="img" aria-label={`${report.visits.length} visits by time and strangeness`}>
      <rect x={PAD.left} y={PAD.top} width={border - PAD.left} height={H - PAD.top - PAD.bottom} fill="#fff" opacity={0.06} />
      <text x={PAD.left + 10} y={PAD.top - 8} fill="#fff" opacity={0.8} className={label}>Learning</text>
      <line x1={PAD.left} x2={W - PAD.right} y1={y(report.threshold)} y2={y(report.threshold)} stroke="#ff8f9c" strokeDasharray="5 6" opacity={0.8} />
      <text x={PAD.left + 10} y={y(report.threshold) - 10} fill="#ff8f9c" className={label}>Unusual above this line</text>
      {report.visits.map((visit, i) =>
        visit.time > now ? null : visit.flagged ? (
          <g key={i} onClick={() => onOpen(visit)} className="cursor-pointer">
            <circle cx={spread(visit)} cy={y(visit.score)} r={open === visit ? 15 : 11} fill="#ff5468" opacity={0.3} />
            <circle cx={spread(visit)} cy={y(visit.score)} r={6} fill="#ff5468" />
          </g>
        ) : (
          <circle key={i} cx={spread(visit)} cy={y(visit.score)} r={3.5} fill={visit.learning ? "#9aa6d8" : "#7f9bff"} opacity={0.75} />
        ),
      )}
      {now < last && <line x1={x(now)} x2={x(now)} y1={PAD.top} y2={H - PAD.bottom} stroke="#fff" opacity={0.5} />}
      {[0, 0.25, 0.5, 0.75, 1].map((part) => (
        <text key={part} x={PAD.left + part * (W - PAD.left - PAD.right)} y={H - 8} fill="#fff" opacity={0.7} className={cn(label, part % 0.5 && "max-sm:hidden")} textAnchor={part === 0 ? "start" : part === 1 ? "end" : "middle"}>
          {clock(first + part * (last - first))}
        </text>
      ))}
    </svg>
  )
}
