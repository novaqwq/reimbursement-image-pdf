import test from 'node:test'
import assert from 'node:assert/strict'
import { indexedDB } from 'fake-indexeddb'
import {
  extract,
  validDate,
  centsOf,
  hashFile,
  fileCheck,
  grouping,
  autoPair,
  manualLink,
  swap,
  issues,
  compare,
} from '../dist/logic.js'
import { newBatch, openStore } from '../dist/storage.js'
import { pagePlan } from '../dist/pdf.js'
import { esc } from '../dist/ui.js'
const read = (...text) =>
  extract({ rows: text.map((text) => ({ text, conf: 0.96 })) })
const form = (id = 'f') => ({
  id,
  ...read('差旅费报销单', '报销金额 ￥ 1,000.00', '报销日期 2026年03月12日'),
})
const proof = (id = 'p') => ({
  id,
  ...read(
    '支付成功',
    '￥1000.00',
    '支付时间 2026-03-12 10:35',
    '交易单号 260301289123801',
  ),
})

test('解析支付时间、中文日期、全角符号、千分位和流水号', () => {
  assert.equal(proof().date, '2026-03-12')
  assert.equal(proof().txn, '260301289123801')
  assert.equal(form().date, proof().date)
  assert.equal(form().amount, 100000)
  assert.equal(read('支付时间2026-03-1210:35').date, '2026-03-12')
  assert.equal(read('日期 2026/9/1').date, '2026-09-01')
  assert.equal(validDate('2026-02-29'), false)
  assert.equal(validDate('2024-02-29'), true)
  assert.equal(centsOf('1.234'), null)
  assert.equal(centsOf('-9'), null)
  assert.equal(centsOf('0.29'), 29)
})
test('含糊、空白或多金额时提示复核', () => {
  assert.equal(read('￥20.00', '￥30.00').amount, null)
  assert.equal(read().kind, 'other')
  assert.equal(read('日期2026年02月31日').date, '')
  assert.equal(read('实付金额￥3.20', '原价￥10.00').amount, 320)
  assert.equal(read('合计￥30.00', '单价￥10.00').amount, 3000)
  assert.equal(read('报销金额 200元', '支付成功').kind, 'other')
})
test('双向唯一且有依据才配对，新增同额候选后撤回自动配对', () => {
  const f = form(),
    p = proof()
  autoPair([p, f])
  assert.equal(p.parent, f.id)
  assert.deepEqual(compare(f, p).evidence, ['金额', '日期'])
  autoPair([p, f, form('other')])
  assert.equal(p.parent, '')
  autoPair([f, p, proof('p2')])
  assert.equal(p.parent, '')
  autoPair([f, p])
  assert.equal(p.parent, 'f')
})
test('金额、日期、流水号冲突或识别太弱不自动配对', () => {
  const f = form(),
    p = proof()
  for (const patch of [
    { amount: 22 },
    { date: '' },
    { date: '2025-03-01' },
    { truncated: true },
    { conf: 0.38 },
    { warnings: ['疑似退款或交易未完成'] },
  ]) {
    assert.equal(compare(f, { ...p, ...patch }).match, false)
  }
  assert.equal(compare({ ...f, txn: 'abcd1234' }, p).match, false)
  assert.equal(compare({ ...f, date: '', txn: p.txn }, p).match, true)
  assert.equal(
    compare({ ...f, date: '', txn: 'X' }, { ...p, txn: 'X' }).match,
    false,
  )
})
test('保留手工操作、一对多、组内重排、总额冲突与无凭证', () => {
  const f = form(),
    p = proof(),
    p2 = proof('p2'),
    f2 = form('f2'),
    other = { id: 'x', ...read() }
  const a = [other, f2, p2, p, f]
  manualLink(p, 'f')
  manualLink(p2, 'f')
  p.amount = 30000
  p2.amount = 70000
  autoPair(a)
  assert.equal(grouping(a).groups[1].conflict, false)
  assert.equal(grouping(a).groups[1].total, 100000)
  swap(a, [f2, f], 'f', -1)
  swap(a, [p2, p], 'p', -1)
  assert.deepEqual(
    grouping(a).ordered.map((x) => x.id),
    ['f', 'p', 'p2', 'f2', 'x'],
  )
  p.amount = 33333
  assert.equal(grouping(a).groups[0].conflict, true)
  assert.ok(issues(a).some((v) => v.includes('缺少凭证')))
  manualLink(p, '')
  p.amount = f.amount
  autoPair([f, p])
  assert.equal(p.parent, '')
  autoPair([p2])
  assert.equal(p2.parent, '')
})
test('按字节去重，文件大小格式限制与转义', async () => {
  assert.equal(
    await hashFile(new Blob(['abc'])),
    await hashFile(new File(['abc'], 'other.jpg')),
  )
  assert.notEqual(
    await hashFile(new Blob(['abc'])),
    await hashFile(new Blob(['def'])),
  )
  assert.match(fileCheck({ size: 30 * 1024 ** 2 }, 0, 0), /20 MB/)
  assert.match(fileCheck({ size: 1, type: 'image/gif' }, 0, 0), /JPG/)
  assert.match(fileCheck({ size: 1, type: 'image/png' }, 60, 0), /60/)
  assert.match(
    fileCheck({ size: 1, type: 'image/png' }, 50, 160 * 1024 ** 2),
    /160 MB/,
  )
  assert.equal(esc('<img src="x">&'), '&lt;img src=&quot;x&quot;&gt;&amp;')
})
test('长图完整分段，旋转后采用横向纸张', () => {
  const doc = { ...form(), w: 700, h: 5200, rotation: 0 }
  const pages = pagePlan({ docs: [doc] })
  assert.ok(pages.length > 1)
  assert.ok(pages[0].y >= pages[0].area.y)
  assert.ok(
    pages.at(-1).y + pages.at(-1).sh <=
      pages[0].area.y + pages[0].area.h + 0.01,
  )
  for (const p of pages.slice(1))
    assert.ok(pages[p.number - 2].y - p.y < p.area.h)
  doc.rotation = 90
  const [p] = pagePlan({ docs: [doc] })
  assert.ok(p.w > p.h)
})
test('本地原图、批次恢复、移除与彻底清空', async () => {
  globalThis.indexedDB = indexedDB
  const db = await openStore()
  const b = newBatch('A'),
    b2 = newBatch('B')
  b.docs = [form()]
  b2.docs = [proof()]
  await db.save(b, [['f', new Blob(['原图'])]])
  await db.save(b2, [['p', new Blob(['图二'])]])
  b.docs[0].note = '车费'
  await db.save(b)
  db.close()
  const next = await openStore()
  assert.equal(
    (await next.batches()).find((d) => d.name === 'A').docs[0].note,
    '车费',
  )
  assert.equal(await (await next.get('f')).text(), '原图')
  await next.remove(b)
  assert.equal(await next.get('f'), undefined)
  assert.equal((await next.batches()).length, 1)
  await next.clear()
  assert.equal(await next.get('p'), undefined)
  assert.equal((await next.batches()).length, 0)
  next.close()
})
test('添加分笔凭证保持已有自动配对，手动调整后重新匹配仍然保留', () => {
  const f = form(),
    a = proof(),
    b = { ...proof('b'), amount: 26000 }
  const docs = [a, b, f]
  autoPair(docs)
  assert.equal(a.link, 'auto')
  manualLink(b, 'f', docs)
  autoPair(docs)
  assert.deepEqual(
    grouping(docs).groups[0].proofs.map((x) => x.id),
    ['p', 'b'],
  )
  assert.ok(grouping(docs).groups[0].conflict)
})
test('尚未处理的文件不会被误配', () => {
  const f = form(),
    p = proof()
  p.pending = true
  autoPair([f, p])
  assert.equal(p.parent, '')
})
test('大尺寸图像在解码前拒绝，三种文件格式都读取真实像素尺寸', async () => {
  const { dimensions, checkedBitmap } = await import('../dist/images.js')
  const { createCanvas } = await import('@napi-rs/canvas')
  const im = createCanvas(235, 484)
  for (const mime of ['image/png', 'image/jpeg', 'image/webp']) {
    const bytes = im.toBuffer(mime)
    assert.deepEqual(dimensions(new Uint8Array(bytes).buffer), [235, 484])
  }
  const huge = new Uint8Array(im.toBuffer('image/png'))
  new DataView(huge.buffer).setUint32(16, 65000)
  await assert.rejects(checkedBitmap(new Blob([huge])), /3200/)
})
