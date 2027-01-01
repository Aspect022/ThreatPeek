"use client"

import Link from "next/link"
import { Shield } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"
import { usePathname, useRouter } from "next/navigation"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const TOOLS = [
  { name: "Scanner", href: "/" },
  { name: "LogWatch", href: "/logwatch" },
  { name: "StegoShield", href: "/stegoshield" },
]

export function SiteHeader() {
  const { user, isLoading, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  return (
    <nav className="bg-foreground">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex justify-between items-center h-16">
          <Link href="/" className="flex items-center">
            <div className="flex-shrink-0 flex items-center">
              <Shield className="mr-2 h-7 w-7 text-white" />
              <span className="hidden text-xl font-semibold tracking-tight text-white sm:inline">ThreatPeek</span>
            </div>
          </Link>

          <div className="flex items-center gap-4 text-sm sm:gap-5 font-medium">
            {TOOLS.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                aria-current={pathname === tool.href ? "page" : undefined}
                className="text-white/75 hover:text-white aria-[current]:text-white aria-[current]:underline aria-[current]:decoration-2 aria-[current]:underline-offset-8"
              >
                {tool.name}
              </Link>
            ))}
            <a href="https://github.com/Aspect022/ThreatPeek" className="hidden text-white/75 hover:text-white sm:inline">
              GitHub
            </a>
            {!isLoading && user && (
              <Link href="/dashboard/scan" className="hidden text-white/75 hover:text-white sm:inline">
                Dashboard
              </Link>
            )}
            {!isLoading && !user && (
              <Button
                variant="outline"
                className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => router.push("/login")}
              >
                Log in
              </Button>
            )}
            {!isLoading && user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button aria-label="Open profile menu" className="inline-flex items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    <Avatar className="h-9 w-9 ring-1 ring-white/30">
                      <AvatarFallback className="bg-primary text-white">
                        {(user.name || user.email || "?").charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="text-xs">
                    Signed in as
                    <div className="text-foreground font-medium truncate">{user.name || user.email}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => router.push("/dashboard/scan")}>Dashboard</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => router.push("/profile")}>Profile</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={async () => {
                      await logout()
                      router.push("/")
                    }}
                  >
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
