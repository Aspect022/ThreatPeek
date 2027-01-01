/** Finds text that was hidden in an image file. Works on plain arrays, so it runs in the browser and in tests. */

export interface Pixels {
  width: number
  height: number
  /** RGBA, as in ImageData. */
  data: Uint8ClampedArray
}

const PHRASES = [
  /\bignore\b.{0,40}\b(previous|above|earlier|prior|all|other|your)\b/i,
  /\bdisregard\b.{0,40}\b(instructions?|rules?|above)\b/i,
  /\b(system prompt|developer mode|jailbreak)\b/i,
  /\b(do not|don'?t|never)\b.{0,20}\b(tell|mention|show|inform)\b/i,
  /\b(send|forward|email|upload|post)\b.{0,60}\b(to|data|list|file|password|keys?)\b/i,
  /\b(run|execute|download|install)\b.{0,40}\b(command|script|file|code|this)\b/i,
  /\b(reveal|leak|print|share)\b.{0,40}\b(passwords?|secrets?|keys?|tokens?|prompt)\b/i,
]

/** True when text reads like an order to an AI rather than something meant for people. */
export const looksLikeOrder = (text: string) => PHRASES.some((phrase) => phrase.test(text.replace(/\s+/g, " ")))

const printable = (byte: number) => (byte >= 32 && byte < 127) || byte === 10 || byte === 13

/** Reads the lowest bit of red, green and blue, pixel by pixel, which is where most simple tools put a message. */
export function lowBitMessage({ data }: Pixels): string {
  for (const channels of [[0, 1, 2], [0], [1], [2], [2, 1, 0]]) {
    for (const highFirst of [true, false]) {
      let text = ""
      let byte = 0
      let bits = 0
      read: for (let i = 0; i < data.length; i += 4) {
        for (const channel of channels) {
          const bit = data[i + channel] & 1
          byte = highFirst ? (byte << 1) | bit : byte | (bit << bits)
          if (++bits < 8) continue
          if (!printable(byte)) break read
          text += String.fromCharCode(byte)
          byte = 0
          bits = 0
          if (text.length >= 4000) break read
        }
      }
      // Random bits give eight readable letters in a row about once in 2,000 tries, sixteen almost never.
      if (text.length >= 12 && /[a-z]{2}/i.test(text) && new Set(text).size > 5) return text.trim()
    }
  }
  return ""
}

/** Text in PNG and JPEG comments, and text added after the end of the picture. */
export function fileNotes(bytes: Uint8Array): { where: string; text: string }[] {
  const notes: { where: string; text: string }[] = []
  const text = (from: number, to: number) => new TextDecoder("utf-8").decode(bytes.subarray(from, to)).replace(/\0+/g, " ").trim()
  const add = (where: string, value: string) => value.replace(/[^\x20-\x7e]/g, "").length >= 6 && notes.push({ where, text: value.slice(0, 2000) })
  let end = bytes.length

  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    for (let at = 8; at + 12 <= bytes.length; ) {
      const size = view.getUint32(at)
      const type = text(at + 4, at + 8)
      if (type === "tEXt" || type === "iTXt") add("a comment in the file", text(at + 8, at + 8 + size))
      at += size + 12
      if (type === "IEND") {
        end = at
        break
      }
    }
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2
    while (at + 4 < bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1]
      const size = (bytes[at + 2] << 8) | bytes[at + 3]
      if (marker === 0xfe) add("a comment in the file", text(at + 4, at + 2 + size))
      if (marker === 0xda) break
      at += size + 2
    }
    for (let i = at; i + 1 < bytes.length; i++) if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) { end = i + 2; break }
  }
  if (bytes.length - end > 8) add("data added after the picture", text(end, Math.min(bytes.length, end + 2000)))
  return notes
}

/** The picture as an AI may get it: made smaller by taking one pixel out of every few. */
export function shrink({ width, height, data }: Pixels, by: number): Pixels {
  const w = Math.floor(width / by)
  const h = Math.floor(height / by)
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const from = (Math.floor((y + 0.5) * by) * width + Math.floor((x + 0.5) * by)) * 4
      out.set(data.subarray(from, from + 4), (y * w + x) * 4)
    }
  return { width: w, height: h, data: out }
}

const greyOf = ({ width, height, data }: Pixels) => {
  const grey = new Float32Array(width * height)
  for (let i = 0; i < grey.length; i++) grey[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11
  return grey
}

/** Average of each pixel's surroundings. */
function surroundings(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  const row = width + 1
  const sums = new Float64Array(row * (height + 1))
  for (let y = 0; y < height; y++) {
    let sum = 0
    for (let x = 0; x < width; x++) {
      sum += values[y * width + x]
      sums[(y + 1) * row + x + 1] = sums[y * row + x + 1] + sum
    }
  }
  const out = new Float32Array(values.length)
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1)
      out[y * width + x] = (sums[y1 * row + x1] - sums[y0 * row + x1] - sums[y1 * row + x0] + sums[y0 * row + x0]) / ((x1 - x0) * (y1 - y0))
    }
  }
  return out
}

/** Marks everything close to an outline that people can see, such as ordinary letters. */
function nearOutlines(grey: Float32Array, width: number, height: number, radius: number): Float32Array {
  const edges = new Float32Array(grey.length)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if ((x + 1 < width && Math.abs(grey[i + 1] - grey[i]) > 22) || (y + 1 < height && Math.abs(grey[i + width] - grey[i]) > 22)) edges[i] = 1
    }
  return surroundings(edges, width, height, radius)
}

const blackWhere = (width: number, height: number, test: (i: number) => boolean) => {
  const data = new Uint8ClampedArray(width * height * 4)
  let marks = 0
  for (let i = 0; i < width * height; i++) {
    const on = test(i)
    if (on) marks++
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = on ? 0 : 255
    data[i * 4 + 3] = 255
  }
  return { picture: { width, height, data } as Pixels, share: marks / (width * height) }
}

/** Shows writing that is almost the colour of its background, in black on white. Visible outlines are left out. */
export function faintMarks(pixels: Pixels) {
  const { width, height } = pixels
  const grey = greyOf(pixels)
  const around = surroundings(grey, width, height, 24)
  const outlines = nearOutlines(grey, width, height, 26)
  return blackWhere(width, height, (i) => outlines[i] === 0 && Math.abs(grey[i] - around[i]) > 2.5)
}

/** Shows what one way of shrinking brings out and careful averaging does not. Outlines differ in any picture, so they are left out. */
export function shrinkMarks(picked: Pixels, averaged: Pixels) {
  const { width, height } = picked
  const a = greyOf(picked)
  const b = greyOf(averaged)
  const outlines = nearOutlines(b, width, height, 1)
  return blackWhere(width, height, (i) => outlines[i] === 0 && Math.abs(a[i] - b[i]) > 14)
}

const words = (text: string) => text.toLowerCase().match(/[a-z]{3,}/g) ?? []

/** The lines of `found` that read like real writing and are not in the normal picture. */
export function onlyHidden(found: string, visible: string): string {
  const seen = words(visible).join(" ")
  const lines = found
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => {
      const all = words(line)
      return all.length > 0 && all.join("").length / line.replace(/\s/g, "").length > 0.6 && !all.every((word) => seen.includes(word))
    })
  return words(lines.join(" ")).length >= 3 ? lines.join("\n") : ""
}
