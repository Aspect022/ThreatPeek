import { spawn } from "node:child_process"
import { tmpdir } from "node:os"

// Helium is on Gemini's free tier. Minimal thinking keeps answers quick and saves quota.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-helium"
const GEMINI_THINKING = process.env.GEMINI_THINKING || "minimal"
const GEMINI_TIMEOUT_MS = 30_000
const CLAUDE_TIMEOUT_MS = 45_000

/** Sends a prompt to the configured model. Returns null when none is set up or the call fails. */
export async function askAI(system: string, prompt: string): Promise<string | null> {
  try {
    if (process.env.AI_PROVIDER === "claude_cli") return await askClaude(system, prompt)
    if (process.env.GEMINI_API_KEY) return await askGemini(system, prompt)
  } catch (err) {
    console.error("AI request failed:", err instanceof Error ? err.message : err)
  }
  return null
}

async function askGemini(system: string, prompt: string) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { thinkingConfig: { thinkingLevel: GEMINI_THINKING } },
      }),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    },
  )
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const data = await res.json()
  const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? []
  return parts.map((part) => part.text ?? "").join("").trim() || null
}

/** Local development only: uses the logged-in Claude Code CLI, so no API key is needed. */
function askClaude(system: string, prompt: string) {
  return new Promise<string | null>((resolve, reject) => {
    const child = spawn(
      process.env.CLAUDE_PATH || "claude",
      [
        "-p", "--model", process.env.CLAUDE_MODEL || "haiku", "--tools", "",
        "--no-session-persistence", "--strict-mcp-config", "--disable-slash-commands",
        "--system-prompt", system,
      ],
      { cwd: tmpdir(), timeout: CLAUDE_TIMEOUT_MS, windowsHide: true },
    )
    let out = ""
    child.stdout.setEncoding("utf8").on("data", (chunk) => (out += chunk))
    child.on("error", reject)
    child.on("close", (code) => (code === 0 ? resolve(out.trim() || null) : reject(new Error(`claude exited with ${code}`))))
    child.stdin.on("error", () => {})
    child.stdin.end(prompt)
  })
}
