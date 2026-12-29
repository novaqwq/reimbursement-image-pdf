// Synthetic source images. No OCR result, amount, classification or links
// are passed to the app: the generated pixels take the normal import route.
const strokes = {
  0: [
    '62,4 42,3 22,20 10,48 9,69 14,86 27,95 44,94 61,74 70,43 71,21 63,9 52,7',
  ],
  1: ['14,30 45,7 40,40 33,94'],
  2: ['13,26 25,10 47,5 62,10 65,23 58,36 8,92 30,88 68,87'],
  3: [
    '10,21 27,9 54,6 65,16 60,27 37,49 53,45 65,52 64,67 50,85 31,94 14,91 6,82',
  ],
  4: ['51,5 13,54 10,63 72,56', '59,27 50,65 46,95'],
  5: ['69,6 21,9 14,46 36,38 57,41 65,53 64,68 53,84 33,92 16,87 8,79'],
  6: ['62,5 46,14 23,37 11,64 13,84 24,94 47,90 61,75 63,58 52,47 38,45 19,57'],
  7: ['8,15 69,7 51,37 29,93'],
  8: [
    '50,43 64,29 67,14 56,6 39,6 20,15 20,29 32,43 57,59 64,75 52,91 31,95 13,87 10,74 17,60 48,43',
  ],
  9: ['63,21 52,8 31,11 16,24 11,45 23,55 40,53 61,37 65,17 53,63 38,94'],
  '.': ['7,86 8,92 11,91'],
  交: [
    '43,7 52,19',
    '10,30 90,23',
    '36,36 14,59',
    '62,33 89,52',
    '66,49 54,66 37,83 9,95',
    '32,52 52,71 86,91',
  ],
  通: [
    '10,15 23,26',
    '5,46 22,41 16,62 18,76 6,87 22,78 53,89 97,90',
    '36,15 81,9 59,30 51,23 63,33',
    '35,36 34,77',
    '36,37 84,30 86,76 78,72',
    '40,51 82,46',
    '40,65 81,60',
    '59,37 59,77',
  ],
  费: [
    '14,15 75,10 73,27 14,32 10,45 88,37 83,51 74,49',
    '39,5 36,32 23,49 5,56',
    '57,4 60,51',
    '24,58 26,81',
    '23,58 74,52 74,80',
    '49,64 45,78 28,90 10,96',
    '54,80 81,95',
  ],
  办: [
    '12,35 73,27 68,67 56,92 39,77',
    '46,5 39,47 31,70 9,93',
    '18,49 6,70',
    '78,41 95,63',
  ],
  公: [
    '36,8 23,33 5,51',
    '60,5 71,27 95,46',
    '47,39 22,83 76,75',
    '62,57 85,91',
  ],
}
function pen(ctx, word, x, y, size) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 100, size / 100)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#224c90'
  ctx.lineWidth = 6.5
  let i = 0
  for (const ch of word) {
    ctx.save()
    ctx.translate(0, Math.sin(2.7 * i) * 3)
    ctx.rotate(0.043 * Math.sin(5 * i++))
    for (const s of strokes[ch]) {
      ctx.beginPath()
      for (const pair of s.split(' ')) {
        const [u, v] = pair.split(',').map(Number)
        ctx.lineTo(u + (93 - v) * 0.053, v)
      }
      ctx.stroke()
    }
    ctx.restore()
    ctx.translate(ch === '.' ? 30 : /[0-9]/.test(ch) ? 78 : 107, 0)
  }
  ctx.restore()
}
function draw(make, form, amount, day, reason) {
  const w = form ? 1152 : 790,
    h = form ? 734 : 1090,
    el = make(w, h),
    c = el.getContext('2d')
  const rect = (x, y, width, height, bg) => {
    c.fillStyle = bg
    c.fillRect(x, y, width, height)
  }
  function txt(
    text,
    x,
    y,
    size,
    color = '#252d42',
    bold = false,
    align = 'left',
  ) {
    c.fillStyle = color
    c.textAlign = align
    c.font =
      (bold ? 'bold ' : '') +
      size +
      'px "Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText(text, x, y)
  }
  rect(0, 0, w, h, form ? '#fffcf4' : '#fff')
  if (form) {
    txt('费用报销单', w / 2, 100, 54, '#34394b', true, 'center')
    txt('合成示例', 924, 70, 26, '#886640')
    txt('报销日期    2026-03-' + day, 68, 189, 35)
    txt('部门    综合部', 795, 189, 33)
    for (let i = 0; i <= 3; i++) rect(55, 233 + i * 123, 1043, 2, '#ada999')
    for (const x of [55, 315, 1098]) rect(x, 233, 2, 370, '#ada999')
    txt('费用项目', 106, 309, 38)
    pen(c, reason, 397, 264, 58)
    txt('报销金额', 106, 432, 38)
    txt('¥', 392, 433, 47)
    pen(c, amount, 464, 378, 58)
    txt('报销事由', 106, 555, 38)
    txt(reason === '交通费' ? '外出办事' : '购买文具', 398, 554, 38)
    txt('经办人    示例甲', 65, 684, 32)
    txt('仅供演示', 935, 684, 26, '#886640')
  } else {
    rect(0, 0, w, h, '#f6f7fa')
    rect(0, 0, w, 955, 'white')
    c.beginPath()
    c.arc(w / 2, 107, 48, 0, Math.PI * 2)
    c.fillStyle = '#19a575'
    c.fill()
    c.lineWidth = 9
    c.strokeStyle = 'white'
    c.beginPath()
    c.moveTo(369, 105)
    c.lineTo(388, 126)
    c.lineTo(421, 91)
    c.stroke()
    txt('支付成功', w / 2, 228, 46, '#17835e', true, 'center')
    txt('¥ ' + amount, w / 2, 367, 80, '#202332', true, 'center')
    rect(62, 450, w - 124, 2, '#e8e8ed')
    ;[
      ['收款商户', reason === '交通费' ? '示例出行' : '示例文具店'],
      ['支付时间', '2026-03-' + day + ' 10:35'],
      ['交易单号', '26030' + day + '89123801'],
      ['付款方式', '账户余额'],
    ].forEach(([key, val], i) => {
      txt(key, 60, 554 + i * 99, 34, '#6b7283')
      txt(val, w - 60, 554 + i * 99, 36, '#292c37', false, 'right')
    })
    txt('合成示例   仅供演示', w / 2, 1040, 30, '#707688', false, 'center')
  }
  return el
}
export function samples(make) {
  return [
    draw(make, false, '86.50', '12', '交通费'),
    draw(make, true, '128.00', '18', '办公费'),
    draw(make, true, '86.50', '12', '交通费'),
    draw(make, false, '128.00', '18', '办公费'),
  ]
}
