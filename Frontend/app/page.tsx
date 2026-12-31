"use client"

import { ScanTypeSelector, type ScanConfig } from "@/components/ui/scan-type-selector"
import { PeekIllustration } from "@/components/peek-illustration"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth } from "@/hooks/use-auth"
import { prepareScan } from "@/lib/scan-client"

export default function LandingPage() {
  const router = useRouter()
  const { user } = useAuth()

  const handleScanStart = (config: ScanConfig) => {
    // Require login for repo and deep scans
    const needsLogin = config.scanType === "repository" || config.scanType === "deep"
    router.push(needsLogin && !user ? "/login" : prepareScan(config))
  }

  return (
    <main>
      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:pb-20 lg:pt-14">
          <div>
            <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
              See what your website is leaking
            </h1>
            <p className="mt-4 max-w-[52ch] text-lg text-white/85">
              ThreatPeek reads a site or a repository the way an attacker would, and shows you the exposed keys,
              passwords and weak spots before someone else finds them.
            </p>
            <div className="mt-8">
              <ScanTypeSelector onScanStart={handleScanStart} />
              {!user && (
                <p className="mt-3 text-sm text-white/80">Deep and repository scans need you to log in first.</p>
              )}
            </div>
          </div>
          <PeekIllustration className="mx-auto w-full max-w-lg" />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-semibold tracking-tight">What it looks for</h2>
        <dl className="mt-8 grid gap-x-12 sm:grid-cols-2">
          {CHECKS.map((check) => (
            <div key={check.name} className="border-t py-6">
              <dt className="text-lg font-semibold">{check.name}</dt>
              <dd className="mt-1 max-w-[56ch] text-muted-foreground">{check.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-foreground text-background">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight">
            The AI explains the problem. It never sees your keys.
          </h2>
          <div className="space-y-4 text-white/80">
            <p>
              After a scan, the AI gets the type of each problem and the file it was found in. The secret itself is left
              out.
            </p>
            <p>
              You get a short assessment, and you can ask for a plain English explanation or a list of fixes in order of
              priority.
            </p>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <p>&copy; {new Date().getFullYear()} ThreatPeek</p>
        <nav aria-label="Footer" className="flex gap-6">
          <Link href="/terms" className="hover:text-foreground">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
          <a href="https://github.com/Aspect022/ThreatPeek" className="hover:text-foreground">
            GitHub
          </a>
        </nav>
      </footer>
    </main>
  )
}

const CHECKS = [
  {
    name: "Keys and passwords",
    detail: "AWS, Stripe, OpenAI, Google, GitHub and other keys, plus database addresses and passwords left in code.",
  },
  {
    name: "Exposed files",
    detail: "Config files, backups and other files that should never be reachable from a browser.",
  },
  {
    name: "Security headers",
    detail: "Missing protections such as a content security policy or a rule against framing your pages.",
  },
  {
    name: "Risky code",
    detail: "Patterns that can lead to cross-site scripting or SQL injection in your scripts.",
  },
]
