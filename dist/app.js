import { $, esc, icon, button, time } from './ui.js'
import {
  labels,
  price,
  extract,
  autoPair,
  manualLink,
  compare,
  unmatchedReason,
  grouping,
  issues,
  swap,
  fileCheck,
  hashFile,
  centsOf,
  transaction,
  validDate,
} from './logic.js'
import { newBatch, openStore } from './storage.js'
import { samples } from './samples.js'
import {
  canvas,
  encode,
  render,
  checkedBitmap,
  pdfImage,
  pixels,
  recognize,
} from './images.js'
import { exportPDF, pagePlan, preview } from './pdf.js'

const all = (q, root = document) => [...root.querySelectorAll(q)]
const modal = $('#modal')
const current = () => batch.docs
const find = (id) => current().find((d) => d.id === id)
const newName = () =>
  new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) +
  ' 报销'
let store,
  batches = [],
  batch,
  filter = 'all',
  view = 'pairs',
  pageIndex = 0,
  busy = false,
  skip = false,
  history = false
let activeId,
  editAngle,
  zoom,
  renderToken = 0,
  modalToken = 0,
  timer,
  askAction
const files = new Map()
const localFile = async (d) => {
  const file = files.get(d.id) || (await store?.get(d.id))
  if (!file) throw Error('未找到本机原图，可能已被浏览器清理。请重新导入。')
  return file
}
function notify(msg) {
  const el = $('#toast')
  clearTimeout(timer)
  el.textContent = msg
  el.hidden = false
  timer = setTimeout(() => (el.hidden = true), 3600)
}
function message(list = []) {
  const el = $('#messages')
  el.hidden = !list.length
  el.innerHTML =
    button('dismiss', '关闭提示', 'close') +
    list.map((s) => '<div>' + esc(s) + '</div>').join('')
}
function setBusy(value, msg = '', progress = 0, canStop = false) {
  busy = value
  $('#status').hidden = !value
  $('#status').innerHTML = value
    ? '<span class="spinner"></span><span>' +
      esc(msg) +
      '</span><progress max="100" value="' +
      Math.min(100, Math.round(progress * 100)) +
      '"></progress>' +
      (canStop && !skip
        ? '<button class="linkbtn" data-act="stop">跳过后续识别</button>'
        : '')
    : ''
  $('#work .panes').inert = value
  $('#work .heading').inert = value
  $('#drop').inert = value
  $('nav').inert = value
}
function storageError() {
  const el = $('#storage')
  el.hidden = false
  el.textContent =
    '无法写入本机存储。请先导出 PDF 和保存原图，刷新可能丢失未保存的更改。可在处理记录中清理空间。'
}
async function save(log = '', add = [], remove = []) {
  batch.updated = Date.now()
  if (log) batch.log.unshift({ at: batch.updated, text: log })
  if (!batches.includes(batch)) batches.unshift(batch)
  for (const [id, file] of add) files.set(id, file)
  for (const id of remove) files.delete(id)
  try {
    if (!store) throw Error()
    const pending = [...files].filter(([id]) => find(id))
    await store.save(batch, pending, remove)
    for (const [id] of pending) files.delete(id)
    if (!files.size) $('#storage').hidden = true
    try {
      localStorage.setItem('piaoce-current', batch.id)
    } catch {}
  } catch {
    storageError()
  }
  savedStatus()
}
function savedStatus() {
  $('#save').innerHTML =
    icon('shield', 16) +
    '<span>' +
    (!$('#storage').hidden
      ? '当前有未保存的更改'
      : batch.log.length
        ? '已保存到此浏览器 · ' + time(batch.updated)
        : '图片和识别结果只保存在此浏览器') +
    '</span>'
}
function openDialog(title, body, foot = '', cls = '') {
  modalToken++
  modal.className = cls
  modal.innerHTML =
    '<div class="dialoghead"><h2 id="modalTitle">' +
    esc(title) +
    '</h2>' +
    button('close', '关闭', 'close') +
    '</div><div class="dialogbody">' +
    body +
    '</div>' +
    (foot ? '<div class="dialogfoot">' + foot + '</div>' : '')
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  const first = modal.querySelector('[autofocus]')
  if (first) first.focus()
}
function close() {
  modalToken++
  modal.close()
  modal.innerHTML = ''
}
const primary = (act, t, cls = 'main') =>
  '<button class="btn ' +
  cls +
  '" data-act="' +
  act +
  '">' +
  esc(t) +
  '</button>'
const cancel = () => primary('close', '取消', '')
function ask(title, body, ok, fn, danger = false) {
  askAction = fn
  openDialog(
    title,
    body,
    cancel() + primary('ok', ok, danger ? 'danger' : 'main'),
  )
}
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function activate(b) {
  batch = b
  filter = 'all'
  view = 'pairs'
  pageIndex = 0
  history = false
  message()
  try {
    localStorage.setItem('piaoce-current', b.id)
  } catch {}
  refresh()
}
function orderedBatches() {
  return [...new Set([batch, ...batches])].sort((a, b) => b.updated - a.updated)
}
function refresh() {
  renderToken++
  savedStatus()
  $('#history').hidden = !history
  $('#work').hidden = history
  for (const b of all('nav button')) {
    const on = b.dataset.act === (history ? 'history' : 'home')
    b.classList.toggle('active', on)
    if (on) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  }
  if (history) return renderHistory()
  $('#batchName').textContent = batch.name
  $('#demoBanner').hidden = !batch.sample
  $('#export').disabled = !current().length
  $('#drop').hidden = batch.sample
  $('#drop').classList.toggle('compact', !!current().length)
  $('#drop .dropcopy h2').textContent = current().length
    ? '拖放或继续添加影像'
    : '拖放报销单和支付凭证到这里'
  renderClass()
  renderPairs()
}
function thumb(d, cls = '') {
  return (
    '<span class="thumb ' +
    cls +
    '"><img alt="" src="' +
    esc(d.thumb) +
    '" style="transform:rotate(' +
    d.rotation +
    'deg)"></span>'
  )
}
function brand(d) {
  return (
    '<span class="tag ' +
    d.kind +
    '">' +
    (d.kind === 'form' && d.hand ? '疑似手写报销单' : labels[d.kind]) +
    '</span>'
  )
}
function rowName(d) {
  return (
    '<span class="fname" title="' + esc(d.name) + '">' + esc(d.name) + '</span>'
  )
}
function review(d) {
  if (d.pending) return '等待识别'
  if (d.checked) return '已核对'
  if (d.failed) return '识别失败'
  return (
    Math.round(d.conf * 100) + '%' + (d.warnings?.length ? ' · 建议复核' : '')
  )
}
function renderClass() {
  const docs = current()
  let list = docs.filter((d) => filter === 'all' || d.kind === filter)
  let html =
    '<div class="panelhead"><h2>' +
    icon('layers', 21) +
    '影像分类<span class="count">' +
    docs.length +
    '</span></h2>' +
    (docs.length
      ? '<button class="linkbtn" data-act="retryAll">重新识别</button>'
      : '') +
    '</div>'
  html +=
    '<div class="filters" role="group" aria-label="按分类筛选">' +
    Object.entries({ all: '全部', ...labels })
      .map(
        ([key, title]) =>
          '<button data-act="filter" data-id="' +
          key +
          '" aria-pressed="' +
          (filter === key) +
          '">' +
          title +
          ' <span>' +
          (key === 'all'
            ? docs.length
            : docs.filter((d) => d.kind === key).length) +
          '</span></button>',
      )
      .join('') +
    '</div>'
  if (!list.length) {
    html +=
      '<div class="empty leftempty"><div class="photos">' +
      icon('photo', 34) +
      '</div><h3>' +
      (docs.length ? '该分类暂无影像' : '还没有上传影像') +
      '</h3><p>' +
      (docs.length ? '选择其他分类查看' : '上传后将自动识别并分类') +
      '</p></div>'
  } else {
    html +=
      '<div class="filelist">' +
      list
        .map(
          (d) =>
            '<button class="filerow" data-act="detail" data-id="' +
            d.id +
            '">' +
            thumb(d) +
            '<span class="meta">' +
            rowName(d) +
            '<span class="subrow">' +
            brand(d) +
            '<small class="' +
            (d.warnings?.length && !d.checked ? 'amber' : '') +
            '">' +
            review(d) +
            '</small></span><span class="num">' +
            price(d.amount) +
            ' <small>' +
            esc(d.date) +
            '</small></span></span>' +
            icon('next', 16) +
            '</button>',
        )
        .join('') +
      '</div>'
  }
  $('#classify').innerHTML = html
}
function renderPairs() {
  const docs = current()
  const { groups, spare } = grouping(docs)
  let html =
    '<div class="panelhead tabs"><div role="group" aria-label="工作区视图">' +
    [
      ['pairs', 'link', '配对工作区'],
      ['pdf', 'doc', 'PDF 预览'],
    ]
      .map(
        ([key, ico, t]) =>
          '<button aria-pressed="' +
          (view === key) +
          '" data-act="view" data-id="' +
          key +
          '">' +
          icon(ico, 19) +
          t +
          '</button>',
      )
      .join('') +
    '</div>' +
    (view === 'pairs'
      ? button('auto', '自动配对', 'spark', '', 'btn small', !docs.length)
      : '') +
    '</div>'
  if (view === 'pdf') {
    if (docs.length) {
      const plan = pagePlan(batch)
      pageIndex = Math.max(0, Math.min(plan.length - 1, pageIndex))
      const p = plan[pageIndex]
      html +=
        '<div class="pdfnav">' +
        button('prev', '上一页', 'prev', '', 'icon', !pageIndex) +
        '<span>第 ' +
        p.number +
        ' / ' +
        plan.length +
        ' 页</span>' +
        button('next', '下一页', 'next', '', 'icon', p.number === plan.length) +
        '<button class="linkbtn" data-act="fullpdf">放大预览</button></div><div id="preview" class="paper">正在生成预览…</div><div class="pagelist">' +
        plan
          .map(
            (page, i) =>
              '<button data-act="page" data-id="' +
              i +
              '" aria-pressed="' +
              (i === pageIndex) +
              '" title="' +
              esc(page.doc.name) +
              '">' +
              (i + 1) +
              '</button>',
          )
          .join('') +
        '</div>'
      $('#pairs').innerHTML = html
      drawPage(plan, false)
      return
    }
    html +=
      '<div class="empty">' +
      icon('doc', 44) +
      '<h3>暂无 PDF 页面</h3><p>上传图片后，可在这里逐页检查导出效果</p></div>'
  } else if (!docs.length) {
    html +=
      '<div class="empty rightempty"><div class="pairart" aria-hidden="true"><div>' +
      icon('receipt', 30) +
      '报销单</div><span>' +
      icon('link', 21) +
      '</span><div>' +
      icon('wallet', 30) +
      '支付凭证</div></div><h3>等待配对</h3><p>根据金额、日期和交易号自动匹配<br>配对后可手动调整顺序、添加备注</p></div>'
  } else {
    const count = groups.reduce((n, g) => n + g.proofs.length, 0)
    html +=
      '<div class="summary"><span>' +
      groups.length +
      ' 张报销单</span><span>已配对 ' +
      count +
      ' 张凭证</span><span class="' +
      (spare.length ? 'amber' : '') +
      '">未配对 ' +
      spare.length +
      ' 张</span></div><div class="groups">'
    const forms = groups.map((g) => g.form)
    for (const [i, g] of groups.entries()) {
      const { form, proofs, total, conflict } = g
      html +=
        '<article class="group"><div class="grouphead"><b>第 ' +
        (i + 1) +
        ' 组</b>' +
        (conflict
          ? '<small class="amber">字段冲突，请核对</small>'
          : proofs.length
            ? '<small class="green">' +
              proofs.length +
              ' 张凭证' +
              (total != null ? ' · 合计 ' + price(total) : '') +
              '</small>'
            : '<small class="amber">缺少凭证</small>') +
        moveButtons(form, forms, '组') +
        '</div>' +
        pairRow(form, forms, null, false)
      html += proofs.map((p) => pairRow(p, proofs, form, true)).join('')
      const free = spare.filter((d) => d.kind === 'proof')
      if (free.length)
        html +=
          '<div class="attach"><select data-attach="' +
          form.id +
          '" aria-label="为第 ' +
          (i + 1) +
          ' 组添加支付凭证"><option value="">＋ 添加未配对凭证</option>' +
          free
            .map(
              (d) =>
                '<option value="' +
                d.id +
                '">' +
                esc(d.name) +
                ' · ' +
                price(d.amount) +
                '</option>',
            )
            .join('') +
          '</select></div>'
      else if (!proofs.length)
        html +=
          '<p class="missing">可继续上传支付凭证，或从其他组调整配对。</p>'
      html += '</article>'
    }
    if (spare.length)
      html +=
        '<article class="group"><div class="grouphead"><b>未配对</b><small>导出时排在末尾</small></div>' +
        spare.map((d) => pairRow(d, spare, null, true)).join('') +
        '</article>'
    html += '</div>'
  }
  $('#pairs').innerHTML = html
}
function moveButtons(d, seq, what) {
  const i = seq.indexOf(d)
  return (
    '<span class="moves">' +
    button('up', '上移' + what, 'up', d.id, 'icon', i === 0) +
    button('down', '下移' + what, 'down', d.id, 'icon', i === seq.length - 1) +
    '</span>'
  )
}
function pairRow(d, seq, form, move) {
  let why = ''
  if (d.kind !== 'form') {
    if (!form) why = unmatchedReason(d, current())
    else {
      const { evidence, conflicts } = compare(form, d)
      why =
        (d.link === 'auto' ? '自动配对' : '手动配对') +
        (evidence.length ? ' · ' + evidence.join('、') + '一致' : '') +
        (conflicts.length ? ' · ' + conflicts.join('、') + '不同' : '')
    }
  }
  return (
    '<div class="pairrow"><button class="linecontent" data-act="detail" data-id="' +
    d.id +
    '">' +
    thumb(d, 'mini') +
    '<span class="meta"><span class="subrow">' +
    brand(d) +
    '<b>' +
    price(d.amount) +
    '</b><small>' +
    esc(d.date) +
    '</small></span>' +
    rowName(d) +
    (why ? '<small>' + esc(why) + '</small>' : '') +
    (d.note ? '<small class="note">' + esc(d.note) + '</small>' : '') +
    '</span></button><div class="rowbuttons">' +
    (d.kind === 'proof'
      ? '<button class="linkbtn" data-act="link" data-id="' +
        d.id +
        '">' +
        (form ? '改配' : '配对') +
        '</button>'
      : '') +
    button('detail', '核对与备注', 'edit', d.id) +
    (move ? moveButtons(d, seq, '影像') : '') +
    '</div></div>'
  )
}
async function drawPage(plan, full) {
  const token = ++renderToken
  const p = plan[pageIndex],
    target = $(full ? '#bigpage' : '#preview')
  try {
    const img = await checkedBitmap(await localFile(p.doc))
    try {
      if (token !== renderToken || !target.isConnected) return
      const el = preview(canvas, img, p, batch, plan.length, full ? 2.4 : 1.6)
      el.setAttribute(
        'aria-label',
        '第 ' + p.number + ' 页 ' + p.doc.name + ' ' + (p.doc.note || ''),
      )
      el.setAttribute('role', 'img')
      target.replaceChildren(el)
    } finally {
      img.close()
    }
  } catch {
    target.textContent = '本页原图读取失败，请检查并重新导入。'
  }
}
function renderHistory() {
  const list = orderedBatches().filter((b) => b.log.length || b.docs.length)
  $('#history').innerHTML =
    '<div class="heading"><h1>处理记录</h1>' +
    primary('home', '返回工作台', '') +
    '</div><div class="panel past">' +
    (!list.length
      ? '<div class="empty">' +
        icon('history', 40) +
        '<h3>暂无处理记录</h3><p>导入图片或新建批次后，记录会保存在此浏览器。</p></div>'
      : list
          .map(
            (b) =>
              '<article class="pastrow"><div class="pasttitle"><div><h3>' +
              esc(b.name) +
              (b.sample ? ' <small>合成示例</small>' : '') +
              '</h3><small>' +
              time(b.updated) +
              ' · ' +
              b.docs.length +
              ' 张影像 · ' +
              pagePlan(b).length +
              ' 页</small></div><div class="actions">' +
              button('resume', '打开', 'folder', b.id, 'btn small') +
              button('removeBatch', '删除批次', 'trash', b.id) +
              '</div></div><details><summary>查看 ' +
              b.log.length +
              ' 条操作</summary>' +
              b.log
                .map(
                  (l) =>
                    '<p><time>' + time(l.at) + '</time>' + esc(l.text) + '</p>',
                )
                .join('') +
              '</details></article>',
          )
          .join('')) +
    '</div>'
}
function resetRecognition(d, out) {
  const fields = extract(out)
  Object.assign(d, fields, { failed: false, pending: false, checked: false })
}
async function runOCR(queue) {
  let failures = 0
  const errors = []
  for (const [i, d] of queue.entries()) {
    const progress = (j = 0, n = 0) =>
      !skip &&
      setBusy(
        true,
        '本机识别 ' +
          (i + 1) +
          ' / ' +
          queue.length +
          (n ? ' · 文字区域 ' + j + '/' + n : ' · 首次需加载模型'),
        (i + j / (n || 1)) / queue.length,
        true,
      )
    if (skip) {
      if (d.pending) {
        d.pending = false
        d.warnings = ['已跳过识别']
        d.failed = true
      }
      continue
    }
    progress()
    try {
      const result = await recognize(
        await pixels(await localFile(d), d.rotation),
        progress,
      )
      resetRecognition(d, result)
    } catch {
      failures++
      if (d.pending) {
        d.failed = true
        d.pending = false
        d.warnings = ['本机识别失败，请手动填写或重试']
      }
      if (failures >= 2) skip = true
    }
    await save()
    renderClass()
  }
  if (failures)
    errors.push(
      '有 ' +
        failures +
        ' 张识别失败。请检查浏览器是否支持 WebAssembly，或打开图片手动填写。',
    )
  if (skip) errors.push('已跳过后续识别。原图已保留，可稍后重新识别。')
  autoPair(current())
  await save(
    '完成本机识别 · ' +
      queue.length +
      ' 张，失败 ' +
      failures +
      ' 张，自动配对 ' +
      current().filter((d) => d.link === 'auto').length +
      ' 张',
  )
  return errors
}
async function ingest(list, demo = false) {
  if (busy || (!demo && !list.length)) return
  if (batch.sample && !demo) {
    notify('请先新建批次，避免和示例混合')
    return
  }
  setBusy(true, '正在读取图片')
  skip = false
  message()
  filter = 'all'
  view = 'pairs'
  const errs = [],
    queue = []
  try {
    if (demo) {
      const images = samples(canvas)
      list = []
      for (const [i, img] of images.entries()) {
        list.push(
          new File([await encode(img)], '示例影像 0' + (i + 1) + '.png', {
            type: 'image/png',
          }),
        )
        img.width = 1
      }
      activate(newBatch('合成示例 · ' + time(Date.now()), true))
    }
    let total = current().reduce((s, d) => s + d.size, 0)
    const hashes = new Set(current().map((d) => d.hash))
    for (const [index, file] of list.entries()) {
      const err = fileCheck(file, current().length, total)
      if (err) {
        errs.push(file.name + ' · ' + err)
        if (current().length >= 60) break
        continue
      }
      setBusy(
        true,
        '读取影像 ' + (index + 1) + ' / ' + list.length,
        index / list.length,
      )
      let img
      try {
        const hash = await hashFile(file)
        if (hashes.has(hash)) {
          errs.push(file.name + ' · 已跳过相同内容的重复图片')
          continue
        }
        img = await checkedBitmap(file)
        const d = {
          ...extract({ rows: [] }),
          id: crypto.randomUUID(),
          name: file.name,
          hash,
          w: img.width,
          h: img.height,
          size: file.size,
          thumb: render(img, 0, 240).toDataURL('image/jpeg', 0.88),
          rotation: 0,
          note: '',
          pending: true,
          link: '',
          parent: '',
          hold: false,
        }
        current().push(d)
        queue.push(d)
        total += file.size
        hashes.add(hash)
        await save('', [[d.id, file]])
      } catch (e) {
        errs.push(
          file.name +
            ' · ' +
            (e.message?.startsWith('宽高')
              ? e.message
              : '文件损坏或浏览器无法读取'),
        )
      } finally {
        img?.close()
      }
    }
    if (queue.length) {
      await save(
        '导入' + (demo ? '合成示例' : '原图') + ' ' + queue.length + ' 张',
      )
      refresh()
      errs.push(...(await runOCR(queue)))
    }
  } finally {
    setBusy(false)
    refresh()
    message(errs)
  }
}
async function retry(docs) {
  skip = false
  if (!docs.length) return
  try {
    const errs = await runOCR(docs)
    message(errs)
  } finally {
    setBusy(false)
    refresh()
  }
}
function promptRetry(docs) {
  ask(
    '重新识别',
    '<p>重新识别 ' +
      docs.length +
      ' 张图片，会替换这些图片的分类和字段，并重新检查配对。原图、备注和旋转角度将保留。</p>',
    '重新识别',
    () => retry(docs),
  )
}
function showBatches() {
  const list = orderedBatches()
  openDialog(
    '管理批次',
    '<label>当前批次名称<input id="rename" value="' +
      esc(batch.name) +
      '" maxlength="36"></label><div class="batchlist">' +
      list
        .map(
          (b) =>
            '<button data-act="resume" data-id="' +
            b.id +
            '"><span>' +
            esc(b.name) +
            (b.id === batch.id ? ' · 当前' : '') +
            '</span><small>' +
            b.docs.length +
            ' 张</small></button>',
        )
        .join('') +
      '</div>',
    primary('new', '新建批次', '') + primary('rename', '保存名称'),
  )
}
function newDialog() {
  openDialog(
    '新建批次',
    '<p>原批次可在「处理记录」中继续整理。</p><label>批次名称<input autofocus id="newname" maxlength="36" value="' +
      esc(newName()) +
      '"></label>',
    cancel() + primary('create', '新建'),
  )
  $('#newname').select()
}
function formOptions(d) {
  return (
    '<option value="">未配对</option>' +
    current()
      .filter((f) => f.kind === 'form' && f !== d)
      .map(
        (f, i) =>
          '<option value="' +
          f.id +
          '" ' +
          (f.id === d.parent ? 'selected' : '') +
          '>第 ' +
          (i + 1) +
          ' 组 · ' +
          esc(f.name) +
          ' · ' +
          price(f.amount) +
          ' ' +
          esc(f.date) +
          '</option>',
      )
      .join('')
  )
}
function linkDialog(d) {
  activeId = d.id
  openDialog(
    '调整配对',
    '<p>' +
      esc(d.name) +
      ' · ' +
      price(d.amount) +
      ' ' +
      esc(d.date) +
      '</p><label>对应报销单<select id="relation">' +
      formOptions(d) +
      '</select></label><p id="evidence" class="muted"></p>',
    cancel() + primary('linkSave', '保存配对'),
  )
  relationInfo(d)
}
function relationInfo(d) {
  const f = find($('#relation').value)
  const { evidence, conflicts } = compare(f, d)
  $('#evidence').textContent = !f
    ? '保留在未配对区，自动配对将跳过这张凭证。'
    : [
        evidence.length ? evidence.join('、') + '一致' : '未发现相符字段',
        conflicts.length ? conflicts.join('、') + '不同，请核对' : '',
      ]
        .filter(Boolean)
        .join('。')
}
async function linkTo(d, id) {
  if (id && !current().some((f) => f.id === id && f.kind === 'form')) return
  manualLink(d, id, current())
  autoPair(current())
  await save(d.name + (id ? ' 配对至 ' + find(id).name : ' 解除配对'))
  refresh()
}
async function detail(d) {
  activeId = d.id
  editAngle = d.rotation
  zoom = 1
  const raw = d.rows
    .map(
      (r) =>
        '<li><span>' +
        esc(r.text) +
        '</span><small>' +
        Math.round(r.conf * 100) +
        '%</small></li>',
    )
    .join('')
  openDialog(
    '核对影像',
    '<div class="detail"><div class="viewer"><div class="tools">' +
      button('shrink', '缩小', 'minus') +
      '<span id="scale">100%</span>' +
      button('zoom', '放大', 'plus') +
      button('rotate', '顺时针旋转', 'rotate') +
      button('original', '下载原图', 'download') +
      '</div><div id="photoView">读取原图中…</div><p>' +
      esc(d.name) +
      ' · ' +
      d.w +
      ' × ' +
      d.h +
      '</p></div>' +
      '<div class="fields">' +
      (d.warnings.length && !d.checked
        ? '<div class="notice">' +
          icon('warning', 17) +
          '<span>' +
          esc(d.warnings.join(' · ')) +
          '</span></div>'
        : '') +
      '<div class="fieldgrid"><label>影像分类<select id="kind">' +
      Object.keys(labels)
        .map(
          (k) =>
            '<option value="' +
            k +
            '" ' +
            (d.kind === k ? 'selected' : '') +
            '>' +
            labels[k] +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      '<label>金额（元）<input id="amount" inputmode="decimal" maxlength="12" value="' +
      (d.amount == null ? '' : (d.amount / 100).toFixed(2)) +
      '" placeholder="未填写"></label></div>' +
      '<label>日期<input id="date" type="date" value="' +
      esc(d.date) +
      '"></label>' +
      '<label>交易号<input id="txn" maxlength="64" value="' +
      esc(d.txn) +
      '" placeholder="无交易号可留空"></label>' +
      '<label id="parentField" ' +
      (d.kind === 'proof' ? '' : 'hidden') +
      '>对应报销单<select id="parent">' +
      formOptions(d) +
      '</select></label>' +
      '<label>备注 <small>将写入 PDF</small><textarea id="note" rows="2" maxlength="96" placeholder="例如，出差交通费">' +
      esc(d.note) +
      '</textarea></label>' +
      '<p id="formError" role="alert"></p><details class="raw"><summary>识别原文 · ' +
      Math.round(d.conf * 100) +
      '%</summary><p>取整图文字平均分和关键字段所在行最低分中的较低值，仅供参考。核对后原文仍保留。</p><ul>' +
      (raw || '<li>没有可用的识别结果</li>') +
      '</ul></details></div></div>',
    button('delete', '移除', 'trash', d.id, 'btn redtext') +
      button('retry', '重新识别', 'rotate', d.id, 'btn') +
      '<span class="spacer"></span>' +
      cancel() +
      primary('saveDoc', '确认并保存'),
    'wide',
  )
  await drawDetail(d)
}
async function drawDetail(d) {
  const token = ++modalToken
  try {
    const img = await checkedBitmap(await localFile(d))
    try {
      if (token !== modalToken || !modal.open) return
      const el = render(img, editAngle, 3400)
      el.setAttribute('role', 'img')
      el.setAttribute('aria-label', d.name)
      $('#photoView').replaceChildren(el)
      resizeDetail()
    } finally {
      img.close()
    }
  } catch {
    if ($('#photoView')) $('#photoView').textContent = '无法加载原图'
  }
}
function resizeDetail() {
  const el = $('#photoView canvas')
  if (!el) return
  const area = $('#photoView')
  el.style.width =
    Math.floor(
      Math.min(
        area.clientWidth - 16,
        ((area.clientHeight - 16) * el.width) / el.height,
      ) * zoom,
    ) + 'px'
  $('#scale').textContent = Math.round(zoom * 100) + '%'
}
async function saveDoc(d) {
  const kind = $('#kind').value,
    amount = $('#amount').value.trim(),
    date = $('#date').value,
    txn = $('#txn').value.trim()
  const err = $('#formError')
  if (amount && centsOf(amount) == null) {
    err.textContent = '请填写有效的非负金额，最多两位小数。'
    return
  }
  if (date && !validDate(date)) {
    err.textContent = '请检查日期，支持 1900 至 2099 年。'
    return
  }
  if (txn && !/^[A-Za-z0-9-]{1,64}$/.test(txn)) {
    err.textContent = '交易号请使用字母、数字或连字符。'
    return
  }
  const old = d.kind
  if (kind !== old) {
    d.link = ''
    d.parent = ''
    d.hold = false
    d.hand = false
  }
  Object.assign(d, {
    kind,
    amount: centsOf(amount),
    date,
    txn: transaction(txn),
    note: $('#note').value.trim(),
    rotation: editAngle,
    checked: kind !== 'other',
    pending: false,
  })
  if (kind === 'proof' && $('#parent').value !== d.parent)
    manualLink(d, $('#parent').value, current())
  autoPair(current())
  await save('核对并保存 ' + d.name)
  close()
  refresh()
  notify('已保存并检查配对')
}
function initiateExport() {
  const warnings = issues(current())
  if (!warnings.length) return generate()
  ask(
    '导出前请核对',
    '<ul class="issues">' +
      warnings.map((w) => '<li>' + esc(w) + '</li>').join('') +
      '</ul><p>将按预览顺序导出全部 ' +
      pagePlan(batch).length +
      ' 页，包含备注和未配对影像。</p>',
    '继续导出 PDF',
    generate,
  )
}
async function generate() {
  setBusy(true, '正在准备 PDF')
  try {
    const out = await exportPDF(
      window.PDFLib,
      batch,
      async (d) => pdfImage(await localFile(d)),
      canvas,
      async (el) => new Uint8Array(await (await encode(el)).arrayBuffer()),
      (n, total) =>
        setBusy(true, '正在生成 PDF · ' + n + ' / ' + total, n / total),
    )
    const blob = new Blob([out], { type: 'application/pdf' })
    const name = batch.name.replace(/[\\/:*?"<>|]/g, '_') + '.pdf'
    download(blob, name)
    await save(
      '生成 PDF · ' +
        pagePlan(batch).length +
        ' 页 · ' +
        (out.length / 1048576).toFixed(2) +
        ' MB',
    )
    notify('已生成 ' + pagePlan(batch).length + ' 页 PDF，已请求下载')
  } catch {
    message([
      '生成 PDF 失败。请检查原图能否打开，或将大批次拆分后重试。已保留当前批次。',
    ])
  } finally {
    setBusy(false)
  }
}
async function move(d, delta) {
  const { groups, spare } = grouping(current())
  const seq =
    d.kind === 'form'
      ? groups.map((g) => g.form)
      : d.parent
        ? groups.find((g) => g.form.id === d.parent).proofs
        : spare
  if (swap(current(), seq, d.id, delta)) {
    await save((delta < 0 ? '上移 ' : '下移 ') + d.name)
    renderPairs()
    const target = $(
      '#pairs [data-id="' +
        d.id +
        '"][data-act="' +
        (delta < 0 ? 'up' : 'down') +
        '"]',
    )
    if (target && !target.disabled) target.focus({ preventScroll: true })
  }
}
function showPrivacy() {
  const bytes = orderedBatches().reduce(
    (n, b) => n + b.docs.reduce((s, d) => s + d.size, 0),
    0,
  )
  openDialog(
    '本机存储与清除',
    '<div class="copy"><h3>本机已存 ' +
      (bytes / 1048576).toFixed(1) +
      ' MB 原图</h3><p>站点只从本站加载识别模型和运行文件。原图、缩略图、文字、备注和配对记录保存在此浏览器的 IndexedDB 中，不上传，也不在设备间同步。</p><p>同一浏览器配置文件的使用者可能看到本机资料。共享设备使用后请清除。无痕模式、清理浏览器数据或空间不足可能导致记录丢失，请另行保管原图和 PDF。</p><p>清除只影响本站的本机数据，不会删除下载文件。</p></div>',
    primary('clear', '清除全部本机资料', 'redtext') +
      primary('close', '知道了'),
  )
}
function help() {
  openDialog(
    '使用帮助',
    '<div class="copy"><h3>导入与识别</h3><p>每批最多 60 张、合计 160 MB，每张最多 20 MB 或 3200 万像素。可多选、拖入或粘贴图片。首次使用约加载 33 MB 本站资源。识别在本机完成，建议使用新版浏览器。</p><h3>核对与配对</h3><p>点击图片可放大、旋转、更正字段或下载原图。手写、倾斜、反光和长截图容易误读，蓝色笔迹只是手写线索。旋转保存后可重新识别。</p><p>交易号相同，或日期与金额都相同，且候选唯一、无冲突时才自动配对。通过「改配」可调整或解除关系，分笔付款请手动加入同一组。</p><h3>预览与导出</h3><p>用上下按钮调整组内凭证及整组顺序。报销单在前，凭证紧跟其后，未配对影像列在最后。长截图会分段，备注会写入 PDF。</p></div>',
    primary('close', '知道了'),
  )
}
async function action(act, id) {
  const d = find(id || activeId)
  if (busy && act !== 'stop') return
  switch (act) {
    case 'home':
      history = false
      refresh()
      break
    case 'history':
      history = true
      refresh()
      break
    case 'privacy':
      showPrivacy()
      break
    case 'help':
      help()
      break
    case 'upload':
      $('#files').click()
      break
    case 'demo':
      await ingest([], true)
      break
    case 'dismiss':
      message()
      break
    case 'new':
      newDialog()
      break
    case 'create': {
      const name = $('#newname').value.trim()
      if (!name) return $('#newname').focus()
      close()
      activate(newBatch(name))
      await save('新建批次')
      break
    }
    case 'batches':
      showBatches()
      break
    case 'rename': {
      const name = $('#rename').value.trim()
      if (!name) return $('#rename').focus()
      batch.name = name
      await save('更改批次名称')
      close()
      refresh()
      break
    }
    case 'resume': {
      const b = orderedBatches().find((b) => b.id === id)
      close()
      activate(b)
      break
    }
    case 'removeBatch': {
      const b = orderedBatches().find((b) => b.id === id)
      ask(
        '删除批次',
        '<p>将从本机删除「' +
          esc(b.name) +
          '」内的 ' +
          b.docs.length +
          ' 张原图和处理记录。此操作无法撤销。</p>',
        '删除批次',
        async () => {
          await store?.remove(b)
          for (const d of b.docs) files.delete(d.id)
          batches = batches.filter((x) => x !== b)
          if (batch === b) batch = batches[0] || newBatch(newName())
          refresh()
        },
        true,
      )
      break
    }
    case 'clear':
      ask(
        '清除全部本机资料',
        '<p>将清除此浏览器内本站的所有批次、图片、识别文字、备注及处理记录，无法恢复。请先保存需要的资料。</p>',
        '确认全部清除',
        async () => {
          await store?.clear()
          batches = []
          files.clear()
          activate(newBatch(newName()))
          try {
            localStorage.removeItem('piaoce-current')
          } catch {}
          notify('已清除全部本机资料')
        },
        true,
      )
      break
    case 'stop':
      skip = true
      $('#status').textContent = '当前图片识别完成后，将跳过后续识别。'
      break
    case 'filter':
      filter = id
      renderClass()
      $('#classify [aria-pressed=true]')?.focus({ preventScroll: true })
      break
    case 'view':
      view = id
      renderPairs()
      $('.tabs [aria-pressed=true]')?.focus({ preventScroll: true })
      break
    case 'page':
      pageIndex = Number(id)
      renderPairs()
      break
    case 'next':
    case 'prev':
      pageIndex += act === 'next' ? 1 : -1
      renderPairs()
      break
    case 'fullpdf': {
      const plan = pagePlan(batch)
      openDialog(
        'PDF 预览 · 第 ' + (pageIndex + 1) + ' / ' + plan.length + ' 页',
        '<div id="bigpage">正在生成预览…</div>',
        button('bigprev', '上一页', 'prev', '', 'btn', !pageIndex) +
          button(
            'bignext',
            '下一页',
            'next',
            '',
            'btn',
            pageIndex === plan.length - 1,
          ),
        'wide',
      )
      await drawPage(plan, true)
      break
    }
    case 'bigprev':
    case 'bignext':
      pageIndex += act === 'bignext' ? 1 : -1
      await action('fullpdf')
      break
    case 'auto':
      autoPair(current())
      await save('检查自动配对')
      renderPairs()
      notify(
        '自动配对 ' +
          current().filter((x) => x.link === 'auto').length +
          ' 张，已保留手动调整',
      )
      break
    case 'link':
      linkDialog(d)
      break
    case 'linkSave':
      await linkTo(d, $('#relation').value)
      close()
      break
    case 'detail':
      await detail(d)
      break
    case 'zoom':
    case 'shrink':
      zoom = Math.max(0.5, Math.min(5, zoom + (act === 'zoom' ? 0.5 : -0.5)))
      resizeDetail()
      break
    case 'rotate':
      editAngle = (editAngle + 90) % 360
      await drawDetail(d)
      break
    case 'original':
      download(await localFile(d), d.name)
      break
    case 'saveDoc':
      await saveDoc(d)
      break
    case 'retry':
      ask(
        '重新识别',
        '<p>按当前角度重新识别，会替换分类和字段。未保存的备注或字段改动将丢失。</p>',
        '重新识别',
        async () => {
          d.rotation = editAngle
          await retry([d])
        },
      )
      break
    case 'retryAll':
      promptRetry([...current()])
      break
    case 'delete':
      ask(
        '移除影像',
        '<p>将从本批次移除「' +
          esc(d.name) +
          '」及其备注。关联的支付凭证仍会保留。</p>',
        '移除',
        async () => {
          batch.docs = current().filter((x) => x !== d)
          autoPair(current())
          await save('移除 ' + d.name, [], [d.id])
          refresh()
        },
        true,
      )
      break
    case 'up':
    case 'down':
      await move(d, act === 'up' ? -1 : 1)
      break
    case 'export':
      await initiateExport()
      break
    case 'ok':
      close()
      await askAction?.()
      break
    case 'close':
      close()
      break
  }
}
function failed(e) {
  if (modal.open) close()
  setBusy(false)
  message([
    e?.message?.startsWith('未找到')
      ? e.message
      : '操作未能完成，请检查可用存储空间或刷新后重试。',
  ])
  notify('操作未能完成')
}
async function start() {
  for (const el of all('[data-icon]')) el.outerHTML = icon(el.dataset.icon)
  try {
    store = await openStore()
    batches = (await store.batches()).sort((a, b) => b.updated - a.updated)
  } catch {
    storageError()
  }
  let last
  try {
    last = localStorage.getItem('piaoce-current')
  } catch {}
  batch =
    batches.find((b) => b.id === last) || batches[0] || newBatch(newName())
  for (const b of batches)
    for (const d of b.docs)
      if (d.pending) {
        d.pending = false
        d.failed = true
        d.warnings = ['上次识别中断，请重新识别']
      }
  refresh()
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-act]')
    if (e.target.id === 'files') return
    if (target && !target.disabled)
      action(target.dataset.act, target.dataset.id).catch(failed)
    else if (e.target.closest('#drop') && !batch.sample && !busy)
      $('#files').click()
  })
  document.addEventListener('change', (e) => {
    const el = e.target
    if (el.id === 'files') {
      const items = [...el.files]
      el.value = ''
      ingest(items).catch(failed)
    }
    if (el.id === 'relation') relationInfo(find(activeId))
    if (el.id === 'kind') $('#parentField').hidden = el.value !== 'proof'
    if (el.dataset.attach && el.value)
      linkTo(find(el.value), el.dataset.attach).catch(failed)
  })
  modal.addEventListener('close', () => {
    if (view === 'pdf' && !history) renderPairs()
  })
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && ['newname', 'rename'].includes(e.target.id)) {
      e.preventDefault()
      action(e.target.id === 'rename' ? 'rename' : 'create').catch(failed)
    }
  })
  window.addEventListener('resize', resizeDetail)
  const zone = $('#drop')
  for (const type of ['dragover', 'drop', 'dragleave'])
    window.addEventListener(type, (e) => {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      if (history || modal.open || busy) return
      zone.classList.toggle('drag', type === 'dragover')
      if (type === 'drop') ingest([...e.dataTransfer.files]).catch(failed)
    })
  window.addEventListener('paste', (e) => {
    if (!modal.open && !busy && !history && e.clipboardData?.files.length)
      ingest([...e.clipboardData.files]).catch(failed)
  })
}
start().catch(failed)
