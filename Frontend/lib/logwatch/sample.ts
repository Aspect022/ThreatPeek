import { seeded } from "./forest"

/** Visitors that attack in the sample log. Used by the tests only: the detector never sees this. */
export const ATTACKERS: Record<string, string> = {
  "198.51.100.23": "guesses passwords",
  "198.51.100.77": "looks for private files",
  "198.51.100.140": "tries SQL injection",
  "198.51.100.201": "copies the whole site",
}

const START = Date.UTC(2027, 0, 1, 4, 30)
const MINUTE = 60_000
const BROWSERS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36",
]

const two = (n: number) => String(n).padStart(2, "0")
const stamp = (time: number) => {
  const d = new Date(time + 330 * MINUTE)
  return `${two(d.getUTCDate())}/${"Jan"}/${d.getUTCFullYear()}:${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} +0530`
}

/** Three hours of made-up traffic for the coffee shop test site: about 400 customers and four attackers. */
export function sampleLog(): string {
  const random = seeded(2027)
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)]
  const between = (a: number, b: number) => a + Math.floor(random() * (b - a + 1))
  const lines: { time: number; text: string }[] = []
  const add = (time: number, ip: string, method: string, path: string, status: number, bytes: number, agent: string) =>
    lines.push({ time, text: `${ip} - - [${stamp(time)}] "${method} ${path} HTTP/1.1" ${status} ${bytes} "-" "${agent}"` })

  for (let i = 0; i < 420; i++) {
    const ip = `203.0.113.${1 + (i % 250)}`
    const agent = pick(BROWSERS)
    let time = START + random() * 178 * MINUTE
    const step = () => (time += between(2, 40) * 1000)
    add(time, ip, "GET", "/", 200, between(14, 19) * 1000, agent)
    add(time + 300, ip, "GET", "/style.css", 200, 8_400, agent)
    add(time + 400, ip, "GET", "/shop.js", 200, 21_300, agent)
    for (let n = between(1, 6); n > 0; n--) {
      step()
      const id = between(1, 24)
      pick([
        () => add(time, ip, "GET", "/menu", 200, between(20, 26) * 1000, agent),
        () => add(time, ip, "GET", `/coffee/${id}`, 200, between(30, 90) * 1000, agent),
        () => add(time, ip, "GET", `/search?q=${pick(["latte", "cold+brew", "filter+coffee", "mocha", "beans+250g", "chef%27s+blend"])}`, 200, between(9, 14) * 1000, agent),
        () => add(time, ip, "POST", "/cart", 200, 420, agent),
        () => add(time, ip, "GET", "/visit-us", 200, 11_800, agent),
      ])()
    }
    if (random() < 0.3) {
      // Customers mistype passwords too.
      for (let n = random() < 0.25 ? between(1, 2) : 0; n > 0; n--) add(step(), ip, "POST", "/login", 401, 310, agent)
      add(step(), ip, "POST", "/login", 200, 540, agent)
      add(step(), ip, "POST", "/checkout", random() < 0.03 ? 500 : 200, 900, agent)
    }
    if (random() < 0.05) add(step(), ip, "GET", "/favicon.ico", 404, 150, agent)
  }

  let time = START + 84 * MINUTE
  for (let i = 0; i < 46; i++) add((time += between(2, 5) * 1000), "198.51.100.23", "POST", "/login", 401, 310, BROWSERS[0])

  time = START + 106 * MINUTE
  for (const path of ["/.env", "/.git/config", "/backup.zip", "/config.php.bak", "/wp-admin/", "/phpmyadmin/", "/.aws/credentials", "/db.sql", "/admin/", "/server-status", "/.env.production", "/id_rsa"])
    add((time += between(1, 3) * 1000), "198.51.100.77", "GET", path, 404, 150, "curl/8.11")

  time = START + 131 * MINUTE
  for (const q of ["latte'", "latte'+OR+'1'='1", "latte'+UNION+SELECT+email,password+FROM+users--", "latte');+DROP+TABLE+orders;--"])
    add((time += between(8, 20) * 1000), "198.51.100.140", "GET", `/search?q=${q}`, random() < 0.5 ? 500 : 200, 9_000, BROWSERS[0])

  time = START + 157 * MINUTE
  for (let i = 0; i < 210; i++) add((time += between(300, 1300)), "198.51.100.201", "GET", `/coffee/${(i % 24) + 1}`, 200, between(30, 90) * 1000, BROWSERS[2])

  return lines.sort((a, b) => a.time - b.time).map((line) => line.text).join("\n")
}
