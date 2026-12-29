import { createCanvas } from '@napi-rs/canvas'
import * as ort from 'onnxruntime-web/wasm'
import * as lib from 'pdf-lib'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createReader } from '../dist/ocr.js'
import { samples } from '../dist/samples.js'
import { extract, autoPair, grouping, swap } from '../dist/logic.js'
import { pagePlan, preview, exportPDF } from '../dist/pdf.js'
const png = (el) => el.toBuffer('image/png')
const read = await createReader(
  ort,
  (file) => new Uint8Array(readFileSync('dist/vendor/' + file)),
)
const bitmaps = samples(createCanvas)
const batch = { name: '合成验证', docs: [], sample: true }
mkdirSync('.local', { recursive: true })
for (const [i, canvas] of bitmaps.entries()) {
  const result = await read(
    canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height),
  )
  const doc = {
    ...extract(result),
    w: canvas.width,
    h: canvas.height,
    rotation: 0,
    id: String(i + 1),
    name: 'image' + (i + 1) + '.png',
  }
  const expected = [
    ['proof', 8650, '12'],
    ['form', 12800, '18', '办公费'],
    ['form', 8650, '12', '交通费'],
    ['proof', 12800, '18'],
  ][i]
  console.log(
    doc.id,
    doc.kind,
    doc.amount,
    doc.date,
    doc.txn,
    doc.hand,
    doc.conf.toFixed(3),
    doc.warnings,
  )
  assert.equal(doc.kind, expected[0])
  assert.equal(doc.amount, expected[1])
  assert.equal(doc.date, '2026-03-' + expected[2])
  if (expected[3]) {
    assert.ok(doc.hand)
    assert.ok(result.rows.some((r) => r.text.includes(expected[3])))
  } else assert.equal(doc.txn, '26030' + expected[2] + '89123801')
  writeFileSync('.local/' + doc.name, png(canvas))
  batch.docs.push(doc)
}
const blank = createCanvas(640, 480)
assert.equal(
  extract(await read(blank.getContext('2d').getImageData(0, 0, 640, 480))).kind,
  'other',
)
autoPair(batch.docs)
const ordered = () => grouping(batch.docs).ordered.map((d) => d.id)
assert.deepEqual(ordered(), ['2', '4', '3', '1'])
swap(
  batch.docs,
  grouping(batch.docs).groups.map((g) => g.form),
  '3',
  -1,
)
assert.deepEqual(ordered(), ['3', '1', '2', '4'])
const pages = pagePlan(batch)
for (const [i, p] of pages.entries()) {
  p.doc.rotation = [0, 90, 180, 270][i]
  p.doc.note = '第 ' + (i + 1) + ' 页 · 手写与旋转核验'
}
const plan = pagePlan(batch)
for (const p of plan) {
  const el = preview(
    createCanvas,
    bitmaps[p.doc.id - 1],
    p,
    batch,
    plan.length,
    1,
  )
  writeFileSync('.local/expected' + p.number + '.png', png(el))
}
const pdf = await exportPDF(
  lib,
  batch,
  async (d) => ({ type: 'image/png', bytes: png(bitmaps[d.id - 1]) }),
  createCanvas,
  png,
)
writeFileSync('.local/synthetic.pdf', pdf)
const parsed = await lib.PDFDocument.load(pdf)
assert.equal(parsed.getPageCount(), 4)
assert.equal(parsed.getTitle(), batch.name)
console.log('实际 PDF 生成成功', ordered(), pdf.length, 'bytes')
