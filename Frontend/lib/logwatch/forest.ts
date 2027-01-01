/**
 * Isolation Forest (Liu, Ting and Zhou, 2008): points that random splits separate quickly are unusual.
 *
 * One change from the paper: splits are drawn a little outside the range seen in training. Without it, a feature
 * that never varied in normal traffic, such as failed logins, could never be split on, and an attack that shows up
 * only there would go unnoticed.
 */

export type Random = () => number

/** Small seeded generator, so the same log always gives the same result. */
export function seeded(seed: number): Random {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Node = { size: number } | { feature: number; at: number; low: Node; high: Node }

export interface Forest {
  trees: Node[]
  sample: number
}

/** Average path length of an unsuccessful search in a binary search tree of n points. */
const averagePath = (n: number) => (n <= 1 ? 0 : n === 2 ? 1 : 2 * (Math.log(n - 1) + 0.5772156649) - (2 * (n - 1)) / n)

function grow(rows: number[][], depth: number, limit: number, random: Random, margin: number): Node {
  if (depth >= limit || rows.length <= 1) return { size: rows.length }
  const feature = Math.floor(random() * rows[0].length)
  let min = Infinity
  let max = -Infinity
  for (const row of rows) {
    min = Math.min(min, row[feature])
    max = Math.max(max, row[feature])
  }
  const at = min - margin + random() * (max - min + 2 * margin)
  return {
    feature,
    at,
    low: grow(rows.filter((row) => row[feature] < at), depth + 1, limit, random, margin),
    high: grow(rows.filter((row) => row[feature] >= at), depth + 1, limit, random, margin),
  }
}

export function train(rows: number[][], { trees = 150, sample = 256, margin = 0.6, seed = 7 } = {}): Forest {
  const random = seeded(seed)
  const size = Math.min(sample, rows.length)
  const limit = Math.ceil(Math.log2(Math.max(size, 2))) + 2
  return {
    sample: size,
    trees: Array.from({ length: trees }, () => {
      const pool = rows.slice()
      for (let i = 0; i < size; i++) {
        const j = i + Math.floor(random() * (pool.length - i))
        ;[pool[i], pool[j]] = [pool[j], pool[i]]
      }
      return grow(pool.slice(0, size), 0, limit, random, margin)
    }),
  }
}

/** 0 to 1. About 0.5 and below is ordinary, higher is stranger. */
export function score(forest: Forest, row: number[]): number {
  let total = 0
  for (const tree of forest.trees) {
    let node = tree
    let depth = 0
    while ("feature" in node) {
      node = row[node.feature] < node.at ? node.low : node.high
      depth++
    }
    total += depth + averagePath(node.size)
  }
  return 2 ** (-total / forest.trees.length / (averagePath(forest.sample) || 1))
}
