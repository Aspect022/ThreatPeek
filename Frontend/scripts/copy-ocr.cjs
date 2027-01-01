// Puts the text reader used by StegoShield in public/ocr, so browsers load it from this site.
const fs = require("node:fs")
const path = require("node:path")

const root = path.join(__dirname, "..")
const out = path.join(root, "public/ocr")
fs.mkdirSync(out, { recursive: true })
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  fs.copyFileSync(path.join(root, "node_modules", file), path.join(out, path.basename(file)))
}
