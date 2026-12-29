// Optional stress examples, deliberately separate from the clean regression set.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import * as ort from 'onnxruntime-web/wasm'
import { readFileSync } from 'node:fs'
import { createReader } from '../dist/ocr.js'
import { samples } from '../dist/samples.js'
import { extract } from '../dist/logic.js'
const read = await createReader(
  ort,
  (file) => new Uint8Array(readFileSync('dist/vendor/' + file)),
)
const docs = samples(createCanvas)
for (const [index, angle, width] of [
  [2, 5, 710],
  [1, -8, 590],
  [2, 12, 340],
  [1, 90, 680],
]) {
  const source = docs[index]
  const target = createCanvas(width, width)
  const c = target.getContext('2d')
  c.fillStyle = '#c4c7cf'
  c.fillRect(0, 0, width, width)
  c.translate(width / 2, width / 2)
  c.rotate((angle * Math.PI) / 180)
  c.scale((width * 0.86) / source.width, (width * 0.86) / source.width)
  c.drawImage(source, -source.width / 2, -source.height / 2)
  const image = await loadImage(target.toBuffer('image/jpeg', 62))
  const decoded = createCanvas(width, width).getContext('2d')
  decoded.drawImage(image, 0, 0)
  const result = extract(await read(decoded.getImageData(0, 0, width, width)))
  const expected =
    index === 2 ? ['form', 8650, '2026-03-12'] : ['form', 12800, '2026-03-18']
  const values = [result.kind, result.amount, result.date]
  console.log({
    angle,
    width,
    values,
    correct: values.map((v, i) => v === expected[i]),
    warning: result.warnings,
  })
}
