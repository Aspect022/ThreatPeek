// Run with: node --experimental-strip-types --test tests/
import assert from "node:assert/strict"
import test from "node:test"
import { registerHooks } from "node:module"

registerHooks({
  resolve: (name, context, next) => next(name.startsWith(".") && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
})
const { analyse, parseLine } = await import("../lib/logwatch/detect.ts")
const { ATTACKERS, sampleLog } = await import("../lib/logwatch/sample.ts")

test("reads a combined log line", () => {
  const hit = parseLine('10.0.0.1 - ana [01/Jan/2027:10:00:05 +0530] "GET /a?b=1 HTTP/2" 404 12 "-" "curl/8"')
  assert.equal(hit.time, Date.UTC(2027, 0, 1, 4, 30, 5))
  assert.deepEqual([hit.ip, hit.path, hit.status, hit.bytes, hit.agent], ["10.0.0.1", "/a?b=1", 404, 12, "curl/8"])
  assert.equal(parseLine("hello"), null)
})

test("finds every attacker in the sample and no customer", () => {
  const report = analyse(sampleLog())
  const flagged = report.visits.filter((visit) => visit.flagged)
  console.log(`threshold ${report.threshold.toFixed(3)}, ${report.hits} requests, ${report.visits.length} visits, learned from ${report.learnedVisits}`)
  for (const v of flagged) console.log(v.ip, v.score.toFixed(3), v.title, "|", v.reasons.join(" "))
  assert.deepEqual([...new Set(flagged.map((visit) => visit.ip))].sort(), Object.keys(ATTACKERS).sort())
})

test("raises few false alarms on a calm log", () => {
  const calm = sampleLog().split("\n").filter((line) => !Object.keys(ATTACKERS).some((ip) => line.startsWith(`${ip} `))).join("\n")
  const report = analyse(calm)
  const later = report.visits.filter((visit) => !visit.learning)
  const alarms = later.filter((visit) => visit.flagged).length
  console.log(`${alarms} false alarms in ${later.length} ordinary visits`)
  assert.ok(alarms <= later.length * 0.01)
})

test("explains what is wrong with an unusable file", () => {
  assert.throws(() => analyse("a,b\n1,2"), /access log/)
  assert.throws(() => analyse(sampleLog().split("\n").slice(0, 20).join("\n")), /too few/)
})
