"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { checkImage, type ImageReport } from "@/lib/stego/check"
import { cn } from "@/lib/utils"

const SAMPLES = [
  { file: "menu.png", name: "Menu" },
  { file: "invoice.png", name: "Invoice" },
  { file: "poster.png", name: "Poster" },
  { file: "logo.png", name: "Logo" },
]

const CHECKS = [
  { name: "Writing in nearly the same colour", detail: "White text on white paper is invisible to you and plain text to an AI." },
  { name: "Pictures that change when they shrink", detail: "AI tools often make pictures smaller first. Some are built to show different text when that happens." },
  { name: "Messages in the pixel values", detail: "A message can be spread over the last bit of each colour." },
  { name: "Notes in the file", detail: "Comments, and data added after the end of the picture." },
]

const choice = "whitespace-nowrap rounded-md px-3 py-1.5 aria-pressed:bg-white aria-pressed:text-foreground"

export default function StegoShieldPage() {
  const [picture, setPicture] = useState<{ url: string; name: string } | null>(null)
  const [step, setStep] = useState("")
  const [report, setReport] = useState<ImageReport | null>(null)
  const [error, setError] = useState("")
  const [shown, setShown] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const run = useRef(0)

  useEffect(
    () => () => {
      if (picture) URL.revokeObjectURL(picture.url)
    },
    [picture],
  )

  async function check(file: Blob, name: string) {
    const id = ++run.current
    setPicture({ url: URL.createObjectURL(file), name })
    setReport(null)
    setShown(null)
    setError("")
    setStep("Opening the picture")
    try {
      const result = await checkImage(file, (next) => id === run.current && setStep(next))
      if (id === run.current) setReport(result)
    } catch (problem) {
      if (id === run.current) setError(problem instanceof Error ? problem.message : "The check didn't finish. Try again.")
    } finally {
      if (id === run.current) setStep("")
    }
  }

  const openSample = async (sample: (typeof SAMPLES)[number]) => {
    const response = await fetch(`/stego/${sample.file}`).catch(() => null)
    if (response?.ok) void check(await response.blob(), sample.name)
    else setError("This sample didn't load. Try again.")
  }

  const order = report?.findings.some((finding) => finding.order)
  const preview = shown !== null ? report?.findings[shown]?.preview : undefined

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6">
      <h1 className="text-4xl font-semibold tracking-tight">What is this picture hiding?</h1>
      <p className="mt-3 max-w-[62ch] text-lg text-muted-foreground">
        A picture can carry text that people don&apos;t see but an AI reads, such as an order to leak data. StegoShield looks
        for it. Everything happens in your browser, so the picture is never uploaded.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button onClick={() => input.current?.click()}>Check your own picture</Button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label="Choose a picture"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void check(file, file.name)
            event.target.value = ""
          }}
        />
        <span className="text-sm text-muted-foreground">or try a sample:</span>
        {SAMPLES.map((sample) => (
          <button
            key={sample.file}
            onClick={() => void openSample(sample)}
            aria-pressed={picture?.name === sample.name}
            className="flex items-center gap-2 rounded-lg border bg-card py-1 pl-1 pr-3 text-sm font-medium hover:border-primary aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
          >
            <img src={`/stego/${sample.file}`} alt="" width={48} height={36} className="rounded" />
            {sample.name}
          </button>
        ))}
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            const file = event.dataTransfer.files[0]
            if (file) void check(file, file.name)
          }}
          className={cn(
            "relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-foreground",
            dragging && "ring-4 ring-primary",
          )}
        >
          {picture ? (
            <img
              src={preview ?? picture.url}
              alt={preview ? "The picture with the hidden writing made visible" : `The picture being checked: ${picture.name}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <p className="px-6 text-center text-white/70">Drop a picture here, or choose a sample above.</p>
          )}
          {step && (
            <span
              aria-hidden
              className="absolute inset-y-0 w-1 animate-scan bg-primary shadow-[0_0_40px_14px_hsl(var(--primary)/.55)] motion-reduce:hidden"
            />
          )}
        </div>
          {report?.findings.some((finding) => finding.preview) && (
            <div
              role="group"
              aria-label="Which version to show"
              className="mt-3 inline-flex rounded-lg bg-foreground p-1 text-sm font-medium text-white"
            >
              <button aria-pressed={shown === null} onClick={() => setShown(null)} className={choice}>
                What you see
              </button>
              {report.findings.map(
                (finding, i) =>
                  finding.preview && (
                    <button key={finding.kind} aria-pressed={shown === i} onClick={() => setShown(i)} className={choice}>
                      What an AI sees
                    </button>
                  ),
              )}
            </div>
          )}
        </div>

        <div aria-live="polite">
          {error && <p className="font-medium text-destructive">{error}</p>}
          {step && <p className="text-lg font-medium">{step}…</p>}
          {!picture && !error && (
            <dl className="divide-y">
              {CHECKS.map((item) => (
                <div key={item.name} className="py-4 first:pt-0">
                  <dt className="font-semibold">{item.name}</dt>
                  <dd className="mt-1 text-muted-foreground">{item.detail}</dd>
                </div>
              ))}
            </dl>
          )}
          {report && (
            <>
              <h2 className={cn("text-2xl font-semibold tracking-tight", order && "text-destructive")}>
                {order ? "Hidden orders for an AI" : report.findings.length ? "Hidden text found" : "Nothing hidden was found"}
              </h2>
              {order && (
                <p className="mt-2 text-muted-foreground">
                  Don&apos;t give this picture to an AI tool that can send messages or open files.
                </p>
              )}
              {!report.findings.length && (
                <p className="mt-2 text-muted-foreground">
                  Encrypted messages look like noise, so this check can&apos;t rule them out.
                </p>
              )}
              <ul className="mt-5 space-y-6">
                {report.findings.map((finding) => (
                  <li key={finding.kind + finding.title}>
                    <h3 className="font-semibold">{finding.title}</h3>
                    <p
                      className={cn(
                        "mt-2 whitespace-pre-wrap break-words rounded-lg p-4 font-mono text-sm leading-relaxed",
                        finding.order ? "bg-destructive text-destructive-foreground" : "bg-foreground text-background",
                      )}
                    >
                      {finding.text}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">{finding.how}</p>
                  </li>
                ))}
              </ul>
              {report.visible && (
                <details className="mt-6 border-t pt-4 text-sm">
                  <summary className="cursor-pointer font-medium">Text anyone can see</summary>
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{report.visible}</p>
                </details>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  )
}
