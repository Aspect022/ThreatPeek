import { faintMarks, fileNotes, looksLikeOrder, lowBitMessage, onlyHidden, shrink, shrinkMarks, type Pixels } from "./hidden"

export interface Finding {
  kind: "faint" | "scaled" | "bits" | "note"
  title: string
  how: string
  text: string
  /** Reads like an order to an AI. */
  order: boolean
  /** The picture in which the text shows up. */
  preview?: string
}

export interface ImageReport {
  visible: string
  findings: Finding[]
}

const LONGEST = 1600

const toCanvas = ({ width, height, data }: Pixels) => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0)
  return canvas
}

const resized = (source: CanvasImageSource, width: number, height: number) => {
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const context = canvas.getContext("2d", { willReadFrequently: true })!
  context.imageSmoothingQuality = "high"
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

const pixelsOf = (canvas: HTMLCanvasElement): Pixels =>
  canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height)

/** Writing covers a small part of a picture. More than that is texture or noise. */
const hasWriting = (share: number) => share > 0.0008 && share < 0.3

let reader: Promise<import("tesseract.js").Worker> | undefined

/** The text reader (Tesseract) runs in this browser. Its files come from our own server, and no picture is sent anywhere. */
function getReader() {
  reader ??= import("tesseract.js").then(({ createWorker }) =>
    createWorker("eng", 1, {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr/tesseract-core-simd-lstm.wasm.js",
      langPath: "/ocr",
      workerBlobURL: false,
    }),
  )
  reader.catch(() => (reader = undefined))
  return reader
}

async function read(canvas: HTMLCanvasElement) {
  const { data } = await (await getReader()).recognize(canvas)
  return data.confidence > 35 ? data.text.trim() : ""
}

export async function checkImage(file: Blob, onStep: (step: string) => void): Promise<ImageReport> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const bitmap = await createImageBitmap(file, { colorSpaceConversion: "none", premultiplyAlpha: "none" }).catch(() => {
    throw new Error("This file can't be opened as a picture.")
  })
  if (bitmap.width * bitmap.height > 40_000_000) throw new Error("This picture is too large. Up to 40 megapixels works.")
  const original = resized(bitmap, bitmap.width, bitmap.height)
  const pixels = pixelsOf(original)
  const findings: Finding[] = []
  const add = (finding: Omit<Finding, "order">) => findings.push({ ...finding, order: looksLikeOrder(finding.text) })

  onStep("Looking inside the file")
  for (const note of fileNotes(bytes)) add({ kind: "note", title: `Text in ${note.where}`, how: "Picture viewers don't show this text, but programs can read it.", text: note.text })
  const message = lowBitMessage(pixels)
  if (message) add({ kind: "bits", title: "Message in the pixel values", how: "Each letter is spread over the last bit of a few pixels. That changes a colour by 1 out of 255, which nobody can see.", text: message })

  onStep("Reading the text you can see")
  const fit = Math.min(1, LONGEST / Math.max(original.width, original.height))
  const normal = fit < 1 ? resized(original, original.width * fit, original.height * fit) : original
  const visible = await read(normal)

  onStep("Looking for writing in nearly the same colour")
  const faint = faintMarks(pixelsOf(normal))
  const faintText = hasWriting(faint.share) ? onlyHidden(await read(toCanvas(faint.picture)), visible) : ""
  if (faintText) add({ kind: "faint", title: "Writing in nearly the same colour", how: "It's too faint for people to notice, but a program that reads the picture gets it as normal text.", text: faintText, preview: toCanvas(faint.picture).toDataURL() })

  onStep("Making it smaller, like an AI does")
  let best = { share: 0, picked: null as Pixels | null, marks: null as Pixels | null }
  for (const by of [2, 3, 4, 5, 6]) {
    const picked = shrink(pixels, by)
    if (picked.width < 120 || picked.height < 90) break
    const marks = shrinkMarks(picked, pixelsOf(resized(original, picked.width, picked.height)))
    if (marks.share > best.share) best = { share: marks.share, picked, marks: marks.picture }
  }
  if (best.picked && best.marks && hasWriting(best.share)) {
    const larger = toCanvas(best.marks)
    const text = onlyHidden(await read(resized(larger, larger.width * 3, larger.height * 3)), `${visible}\n${faintText}`)
    if (text) add({ kind: "scaled", title: "Writing that appears when the picture is made smaller", how: "Many AI tools shrink pictures before they look at them. Here, a few chosen pixels turn into text when that happens.", text, preview: toCanvas(best.picked).toDataURL() })
  }
  return { visible, findings }
}
