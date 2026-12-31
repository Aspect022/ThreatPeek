"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/hooks/use-auth"
import { prepareScan } from "@/lib/scan-client"
import { Card, CardContent } from "@/components/ui/card"
import { ScanTypeSelector } from "@/components/ui/scan-type-selector"
import { CheckCircle2 } from "lucide-react"
import { DashboardTabs } from "@/components/dashboard/dashboard-tabs"

export default function DashboardScanPage() {
  const router = useRouter()
  const { user, isLoading } = useAuth()

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login")
    }
  }, [isLoading, user, router])

  const previousScans = [
    { type: "Normal scan", issues: 13, date: "31-08-2025", status: "completed" },
    { type: "GitHub scan", issues: 1, date: "01-09-2025", status: "completed" },
    { type: "Deep scan", issues: 17, date: "03-09-2025", status: "completed" },
  ]

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 md:py-10">
      {/* Primary dashboard tabs */}
      <div className="mb-6">
        <DashboardTabs />
      </div>

      {/* Scan section */}
      <section className="mb-10">
        <h1 className="mb-4 text-balance text-3xl font-semibold tracking-tight">Scan a website or repository</h1>
        <ScanTypeSelector onScanStart={(config) => router.push(prepareScan(config))} />
      </section>

      {/* Previous scans - centered column */}
      <section aria-labelledby="previous-scans" className="mx-auto w-full max-w-3xl">
        <h2 id="previous-scans" className="mb-4 text-xl font-semibold">
          Previous scans
        </h2>
        <div className="space-y-3">
          {previousScans.map((s, i) => (
            <Card key={i}>
              <CardContent className="flex items-center justify-between py-4">
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    {s.type} <CheckCircle2 className="h-4 w-4 text-green-600" />
                  </div>
                  <p className="text-sm text-muted-foreground">completed at: {s.date}</p>
                </div>
                <div className="text-sm">
                  <span className="font-semibold">{s.issues}</span> issues found
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </main>
  )
}
