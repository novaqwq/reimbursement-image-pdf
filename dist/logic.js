export const labels = { form: '报销单', proof: '支付凭证', other: '待确认' }
export const LIMIT = {
  count: 60,
  file: 20 * 1024 ** 2,
  total: 160 * 1024 ** 2,
  pixels: 32000000,
}
export const price = (cents) =>
  cents == null ? '金额未识别' : '¥' + (cents / 100).toFixed(2)
export const centsOf = (s) =>
  s && /^\d{1,9}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null
export const transaction = (s) => s.toUpperCase().replace(/[\s-]/g, '')
export function validDate(s) {
  if (!/^(19|20)\d\d-\d\d-\d\d$/.test(s)) return false
  const d = new Date(s + 'T00:00:00Z')
  return !isNaN(d) && d.toISOString().slice(0, 10) === s
}
export function extract({ rows, ink = false, truncated = false }) {
  const data = rows.map(({ text, conf }) => ({
    s: text.normalize('NFKC').replace(/[\s,，]/g, ''),
    conf,
  }))
  const all = data.map((r) => r.s).join('\n')
  const form =
    /报销[单凭表款]|费用报销|差旅费报销|领款单|报销人|报销事由|报销金额|报销日期|费用报支/.test(
      all,
    )
  const pay =
    /支付成功|付款成功|交易成功|已支付|已付款|交易详情|付款详情|支付凭证|转账成功|支付时间|付款时间|收款方|支付方式|微信支付|支付宝|付款方式|支出详情|支付完成/.test(
      all,
    )
  const ambiguous = form && pay && !/报销单/.test(all)
  const kind = ambiguous ? 'other' : form ? 'form' : pay ? 'proof' : 'other'
  const guess = {
    kind,
    hand: kind === 'form' && ink,
    amount: null,
    date: '',
    txn: '',
    warnings: [],
    rows,
    truncated,
  }
  const fields = { amount: [], date: [], txn: [] }
  function add(field, value, rank, row) {
    if (value !== null && value !== '')
      fields[field].push({ value, rank, conf: row.conf })
  }
  for (const row of data) {
    const { s } = row
    for (const m of s.matchAll(
      /(?<!\d)((?:19|20)\d\d)[年./-](\d{1,2})[月./-](\d{1,2})(?=\d{1,2}:\d{2}|[^\d]|$)/g,
    )) {
      const day =
        m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0')
      if (validDate(day))
        add(
          'date',
          day,
          /支付时间|付款时间|报销日期|交易时间|消费日期|发生日期/.test(s)
            ? 2
            : 1,
          row,
        )
    }
    for (const m of s.matchAll(
      /(?:交易(?:单号|流水号|编号|号|ID)|支付单号|转账单号|流水号)[:#]?([A-Za-z\d-]{6,64})/gi,
    )) {
      if (transaction(m[1]).length >= 6) add('txn', transaction(m[1]), 2, row)
    }
    const strong =
      /实际支付|实付|合计金额|报销金额|合计|付款金额|支付金额|总金额|金额小写/.test(
        s,
      )
    for (const m of s.matchAll(
      /(?:实际支付|实付|合计金额|报销金额|合计|付款金额|支付金额|总金额|金额小写|金额|小写|[¥￥])[:(（]?[-−]?[¥￥]?(\d{1,9}(?:\.\d{1,2})?)(?![\d.])/g,
    )) {
      add('amount', centsOf(m[1]), strong ? 3 : 2, row)
    }
    const amount = s.match(/^[-−]?(\d{1,9}\.\d{2})元?$/)
    if (amount) add('amount', centsOf(amount[1]), 1, row)
    const yuan = s.match(/(?<![\d.])(\d{1,9}(?:\.\d{1,2})?)元(?:整)?$/)
    if (yuan) add('amount', centsOf(yuan[1]), strong ? 3 : 1, row)
  }
  const names = { date: '日期', amount: '金额', txn: '交易号' }
  const keyScores = []
  for (const key in fields) {
    const candidates = fields[key].sort(
      (a, b) => b.rank - a.rank || b.conf - a.conf,
    )
    if (!candidates.length) continue
    const top = candidates[0]
    if (candidates.some((x) => x.rank === top.rank && x.value !== top.value)) {
      guess.warnings.push('存在多个' + names[key])
      continue
    }
    guess[key] = top.value
    keyScores.push(top.conf)
    if (top.conf < 0.8) guess.warnings.push(names[key] + '置信度低')
  }
  const mean = rows.reduce((n, r) => n + r.conf, 0) / Math.max(rows.length, 1)
  guess.conf = Math.min(mean, ...keyScores)
  if (guess.conf < 0.8 && rows.length && !guess.warnings.length)
    guess.warnings.push('文字置信度低')
  if (kind === 'other')
    guess.warnings.push(
      !rows.length
        ? '未识别到清晰文字'
        : ambiguous
          ? '分类线索冲突'
          : '分类依据不足',
    )
  if (guess.amount == null) guess.warnings.push('缺少金额')
  if (!guess.date && !guess.txn) guess.warnings.push('缺少日期或交易号')
  if (guess.hand) guess.warnings.push('疑似手写')
  if (truncated) guess.warnings.push('文字过多，仅识别前 85 个区域')
  if (/退款成功|已退款|已撤销|支付失败|已关闭|已取消|交易失败/.test(all))
    guess.warnings.push('疑似退款或交易未完成')
  return guess
}
export function compare(form, proof) {
  const evidence = [],
    conflicts = []
  if (!form || !proof) return { evidence, conflicts, match: false }
  for (const [key, label] of [
    ['amount', '金额'],
    ['date', '日期'],
    ['txn', '交易号'],
  ]) {
    if (
      form[key] != null &&
      form[key] !== '' &&
      proof[key] != null &&
      proof[key] !== ''
    ) {
      if (form[key] === proof[key]) evidence.push(label)
      else conflicts.push(label)
    }
  }
  const bad = (d) =>
    d.pending ||
    (!d.checked &&
      (d.conf < 0.6 ||
        d.truncated ||
        d.warnings?.some((w) => /多个|退款|失败/.test(w))))
  const match =
    !bad(form) &&
    !bad(proof) &&
    !conflicts.length &&
    ((evidence.includes('交易号') && form.txn.length >= 6) ||
      (form.amount > 0 &&
        evidence.includes('金额') &&
        evidence.includes('日期')))
  return { evidence, conflicts, match }
}
export const proofsOf = (docs, id) =>
  docs.filter((x) => x.kind === 'proof' && x.parent === id)
export function unmatchedReason(doc, docs) {
  if (doc.kind === 'other') return '请确认分类'
  if (doc.hold) return '手动解除，暂不配对'
  const options = docs
    .filter((d) => d.kind === 'form')
    .map((f) => compare(f, doc))
  if (options.some((o) => o.match)) return '候选不唯一或已有配对'
  if (options.some((o) => o.conflicts.length && o.evidence.length))
    return '字段冲突，请核对'
  return '缺少唯一匹配依据'
}
export function autoPair(docs) {
  const forms = docs.filter((x) => x.kind === 'form')
  const proofs = docs.filter((x) => x.kind === 'proof')
  for (const d of docs) {
    if (
      d.kind !== 'proof' ||
      !forms.some((f) => f.id === d.parent) ||
      d.link === 'auto'
    ) {
      d.parent = ''
      d.link = ''
    }
  }
  // Require mutual uniqueness across the *whole* batch, even after more files
  // arrive. An explicit manual link or unpair operation always takes priority.
  for (const p of proofs) {
    if (p.parent || p.hold) continue
    const options = forms.filter((f) => compare(f, p).match)
    if (options.length !== 1) continue
    const f = options[0]
    if (
      proofs.some((q) => q !== p && (q.parent === f.id || compare(f, q).match))
    )
      continue
    p.parent = f.id
    p.link = 'auto'
  }
}
export function manualLink(doc, id, docs = []) {
  // Adding another payment explicitly confirms the existing members of that
  // group. A later automatic pass must not evict the first payment.
  if (id)
    for (const previous of proofsOf(docs, id)) {
      if (previous.link === 'auto') previous.link = 'manual'
    }
  doc.parent = id
  doc.link = id ? 'manual' : ''
  doc.hold = !id
}
export function grouping(docs) {
  const groups = docs
    .filter((d) => d.kind === 'form')
    .map((form) => {
      const proofs = proofsOf(docs, form.id)
      const total =
        proofs.length && proofs.every((p) => p.amount != null)
          ? proofs.reduce((a, p) => a + p.amount, 0)
          : null
      const conflict =
        proofs.some((p) =>
          compare(form, p).conflicts.some((v) => v !== '金额'),
        ) ||
        (form.amount != null && total != null && total !== form.amount)
      return { form, proofs, total, conflict }
    })
  const spare = docs.filter((d) => d.kind !== 'form' && !d.parent)
  const ordered = [...groups.flatMap((g) => [g.form, ...g.proofs]), ...spare]
  return { groups, spare, ordered }
}
export function issues(docs) {
  const { groups, spare } = grouping(docs)
  return [
    [
      docs.filter((d) => !d.checked && d.warnings?.length).length,
      '张影像建议复核',
    ],
    [groups.filter((g) => !g.proofs.length).length, '张报销单缺少凭证'],
    [groups.filter((g) => g.conflict).length, '组配对存在字段冲突'],
    [spare.length, '张未配对影像将附在末尾'],
  ]
    .filter(([n]) => n)
    .map(([n, s]) => n + ' ' + s)
}
export function swap(docs, seq, id, offset) {
  const i = seq.findIndex((d) => d.id === id)
  if (i < 0 || !seq[i + offset]) return false
  const a = docs.indexOf(seq[i]),
    b = docs.indexOf(seq[i + offset])
  ;[docs[a], docs[b]] = [docs[b], docs[a]]
  return true
}
export function fileCheck(file, count, total) {
  if (count >= LIMIT.count) return '每批最多 60 张'
  if (!file.size) return '空文件'
  if (file.size > LIMIT.file) return '单张超过 20 MB'
  if (total + file.size > LIMIT.total) return '本批总大小超过 160 MB'
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())
  )
    return '仅支持 JPG、PNG 和 WebP'
  return ''
}
export async function hashFile(f) {
  const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer())
  return Array.from(new Uint8Array(digest), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}
