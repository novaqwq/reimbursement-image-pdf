import { grouping, price, labels } from './logic.js'

export function pagePlan(batch) {
  const pages = []
  const { ordered, groups } = grouping(batch.docs)
  for (const doc of ordered) {
    const turn = doc.rotation || 0
    const [iw, ih] = turn % 180 ? [doc.h, doc.w] : [doc.w, doc.h]
    const [w, h] = iw > ih ? [841.89, 595.28] : [595.28, 841.89]
    const group = groups.findIndex(
      (g) => g.form === doc || g.proofs.includes(doc),
    )
    const area = { x: 24, y: 58, w: w - 48, h: h - 123 }
    let scale = Math.min(area.w / iw, area.h / ih)
    const fitW = (iw * scale) / area.w,
      fitH = (ih * scale) / area.h
    // Split very long screenshots with a small overlap. Keep normal phone
    // captures intact. Wide scans use the same rule along the other axis.
    if (fitW < 0.49) scale = Math.min(area.w / iw, (area.h * 15) / ih)
    if (fitH < 0.49) scale = Math.min(area.h / ih, (area.w * 15) / iw)
    const sw = iw * scale,
      sh = ih * scale
    const count = Math.max(
      1,
      Math.ceil(
        Math.max(
          (sw - area.w) / (area.w - 18),
          (sh - area.h) / (area.h - 18),
          0,
        ) - 0.00001,
      ) + 1,
    )
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : i / (count - 1)
      const x =
        area.x +
        Math.max(0, area.w - sw) / 2 -
        Math.max(0, sw - area.w) * offset
      const y =
        area.y +
        Math.max(0, area.h - sh) / 2 -
        Math.max(0, sh - area.h) * offset
      pages.push({
        doc,
        w,
        h,
        area,
        sw,
        sh,
        x,
        y,
        turn,
        scale,
        group,
        part: i + 1,
        count,
        number: pages.length + 1,
      })
    }
  }
  return pages
}
export function band(c, p, batch, total, footer) {
  const { w, h, doc } = p
  c.save()
  c.fillStyle = '#fff'
  c.fillRect(0, 0, w, footer ? 66 : 56)
  function line(t, x, y, size, max, color = '#242739', align = 'left') {
    c.font = '' + size + 'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif'
    c.fillStyle = color
    c.textAlign = align
    c.fillText(t, x, y, max)
  }
  c.fillStyle = '#ced2dc'
  c.fillRect(24, footer ? 5 : 51, w - 48, 0.7)
  if (!footer) {
    const head = (batch.sample ? '[合成示例] ' : '') + batch.name
    line(head, 24, 22, 12, w - 190)
    line(
      (p.group < 0 ? '未配对' : '第 ' + (p.group + 1) + ' 组') +
        '  /  ' +
        labels[doc.kind],
      w - 24,
      22,
      11,
      150,
      '#42378e',
      'right',
    )
    line(
      [
        doc.date,
        doc.amount == null ? '' : price(doc.amount),
        doc.txn ? '交易号 ' + doc.txn : '',
      ]
        .filter(Boolean)
        .join('     ') || '字段待核对',
      24,
      40,
      9,
      w - 48,
      '#515568',
    )
  } else {
    const note = Array.from(doc.note || '')
    const wrap = Math.floor((w - 55) / 9)
    const str = note.length ? '备注  ' + note.join('') : ''
    const chars = Array.from(str.replace(/[\r\n]/g, ' '))
    line(chars.slice(0, wrap).join(''), 24, 20, 9, w - 48)
    line(chars.slice(wrap).join(''), 24, 33, 9, w - 48)
    line(
      doc.name + (p.count > 1 ? '   分段 ' + p.part + '/' + p.count : ''),
      24,
      51,
      9,
      w - 160,
      '#676b78',
    )
    line(p.number + ' / ' + total, w - 24, 51, 10, 96, '#515568', 'right')
  }
  c.restore()
}
export function preview(make, src, p, batch, total, res = 1.4) {
  const el = make(Math.ceil(p.w * res), Math.ceil(p.h * res))
  const c = el.getContext('2d')
  c.scale(res, res)
  c.fillStyle = '#fff'
  c.fillRect(0, 0, p.w, p.h)
  c.save()
  const { x, y, w, h } = p.area
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.translate(p.x + p.sw / 2, p.y + p.sh / 2)
  c.rotate((p.turn * Math.PI) / 180)
  c.drawImage(
    src,
    (-p.doc.w * p.scale) / 2,
    (-p.doc.h * p.scale) / 2,
    p.doc.w * p.scale,
    p.doc.h * p.scale,
  )
  c.restore()
  band(c, p, batch, total, false)
  c.translate(0, p.h - 65)
  band(c, p, batch, total, true)
  return el
}

// Embed JPEG/PNG originals only when their pixel axes match the browser view.
// Re-encode WebP and EXIF-oriented images from the decoded, upright pixels.
export async function exportPDF(
  lib,
  batch,
  source,
  make,
  png,
  progress = () => {},
) {
  const pdf = await lib.PDFDocument.create()
  pdf.setTitle(batch.name)
  pdf.setCreator('Piaoce')
  const pages = pagePlan(batch)
  let last = null,
    img
  for (const p of pages) {
    progress(p.number, pages.length)
    const page = pdf.addPage([p.w, p.h])
    if (last !== p.doc.id) {
      const { bytes, type } = await source(p.doc)
      img =
        type === 'image/png'
          ? await pdf.embedPng(bytes)
          : await pdf.embedJpg(bytes)
      await img.embed()
      last = p.doc.id
    }
    const { area: a, sw, sh, x, y, scale, turn } = p
    page.pushOperators(
      lib.pushGraphicsState(),
      lib.rectangle(a.x, p.h - a.y - a.h, a.w, a.h),
      lib.clip(),
      lib.endPath(),
    )
    const dx = turn === 90 || turn === 180 ? sw : 0
    const dy = turn === 90 || turn === 180 ? sh : 0
    const width = p.doc.w * scale,
      height = p.doc.h * scale
    page.drawImage(img, {
      x: x + dx,
      y: p.h - y - sh + dy,
      width,
      height,
      rotate: lib.degrees(-turn),
    })
    page.pushOperators(lib.popGraphicsState())
    for (const footer of [false, true]) {
      const height = footer ? 65 : 56
      const el = make(Math.ceil(p.w * 3), height * 3)
      const c = el.getContext('2d')
      c.scale(3, 3)
      band(c, p, batch, pages.length, footer)
      const strip = await pdf.embedPng(await png(el))
      await strip.embed()
      page.drawImage(strip, {
        x: 0,
        y: footer ? 0 : p.h - height,
        width: p.w,
        height,
      })
      el.width = 1
    }
  }
  return pdf.save({ objectsPerTick: 8 })
}
