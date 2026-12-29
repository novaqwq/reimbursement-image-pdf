// Shared by the module worker and the reproducible WASM integration test.
// PaddleOCR v5 mobile expects planar BGR. Coordinates refer to the input bitmap.
function tensor(ort, src, w, h, box) {
  const { data, width, height } = src
  const area = w * h
  const values = new Float32Array(area * 3)
  const cos = Math.cos(box?.angle || 0),
    sin = Math.sin(box?.angle || 0)
  const valid = box ? Math.min(w, Math.ceil((box.w * 48) / box.h)) : w
  const sx = (box?.w || width) / valid,
    sy = (box?.h || height) / h
  const x0 = box ? box.cx - (cos * box.w) / 2 + (sin * box.h) / 2 : 0
  const y0 = box ? box.cy - (sin * box.w) / 2 - (cos * box.h) / 2 : 0
  const means = box ? [0.5, 0.5, 0.5] : [0.485, 0.456, 0.406]
  const std = box ? [0.5, 0.5, 0.5] : [0.229, 0.224, 0.225]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < valid; x++) {
      const px = Math.max(
        0,
        Math.min(
          width - 1,
          x0 + cos * (x + 0.5) * sx - sin * (y + 0.5) * sy - 0.5,
        ),
      )
      const py = Math.max(
        0,
        Math.min(
          height - 1,
          y0 + sin * (x + 0.5) * sx + cos * (y + 0.5) * sy - 0.5,
        ),
      )
      const dx = px - (px | 0),
        dy = py - (py | 0)
      const a = 4 * ((py | 0) * width + (px | 0))
      const b = a + (px < width - 1 ? 4 : 0)
      const step = py < height - 1 ? 4 * width : 0
      for (let k = 0; k < 3; k++) {
        const i = a + 2 - k,
          j = b + 2 - k
        const z =
          (1 - dy) * (data[i] * (1 - dx) + data[j] * dx) +
          dy * (data[i + step] * (1 - dx) + data[j + step] * dx)
        values[k * area + y * w + x] = (z / 255 - means[k]) / std[k]
      }
    }
  }
  return new ort.Tensor('float32', values, [1, 3, h, w])
}

// Flood-fill DB probability islands. Estimate the baseline from second moments
// and expand the short edges to restore the strokes beyond the scoring mask.
function regions(probs, w, h, src) {
  const list = [],
    queue = new Int32Array(w * h)
  const xs = src.width / w,
    ys = src.height / h
  for (let p = 0; p < w * h; p++) {
    if (probs[p] < 0.3) continue
    let n = 1,
      score = probs[p],
      x = 0,
      y = 0,
      xx = 0,
      xy = 0,
      yy = 0
    queue[0] = p
    probs[p] = 0
    for (let i = 0; i < n; i++) {
      const t = queue[i],
        a = t % w,
        b = (t / w) | 0
      x += a
      y += b
      xx += a * a
      xy += a * b
      yy += b * b
      for (let k = -1; k <= 1; k++)
        for (let l = -1; l <= 1; l++) {
          if (l + a < 0 || l + a >= w) continue
          const j = t + k * w + l
          if (probs[j] >= 0.3) {
            score += probs[j]
            probs[j] = 0
            queue[n++] = j
          }
        }
    }
    if (n < 14 || score / n < 0.48) continue
    const vx = xx - (x * x) / n,
      vy = yy - (y * y) / n
    let angle =
      vx > 2.2 * vy ? 0.5 * Math.atan2(2 * (xy - (x * y) / n), vx - vy) : 0
    if (Math.abs(angle) < 0.016 || Math.abs(angle) > 0.4) angle = 0
    let l = w + h,
      t = l,
      r = -l,
      b = r
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (let i = 0; i < n; i++) {
      const a = queue[i] % w,
        d = (queue[i] / w) | 0
      const u = c * a + s * d,
        v = c * d - s * a
      l = Math.min(l, u)
      t = Math.min(t, v)
      r = Math.max(r, u)
      b = Math.max(b, v)
    }
    if (b - t < 3 || r - l < 3) continue
    const extra = (1.55 * (r - l) * (b - t)) / (r - l + b - t)
    list.push({
      cx: ((l + r) * c - (t + b) * s) * 0.5 * xs,
      cy: ((l + r) * s + (t + b) * c) * 0.5 * ys,
      w: (r - l + extra + 2) * xs,
      h: (b - t + extra + 2) * ys,
      angle,
      score: score / n,
    })
  }
  return list.sort((a, b) => a.cy - b.cy)
}

function decode({ data, dims }, dict) {
  const size = dims.at(-1)
  if (dict.length !== size) throw new Error('字典与模型不匹配')
  let prev = -1,
    text = '',
    score = 0,
    count = 0
  for (let offset = 0; offset < data.length; offset += size) {
    let idx = 0
    for (let i = 1; i < size; i++)
      if (data[offset + i] > data[offset + idx]) idx = i
    if (idx && idx !== prev) {
      score += data[offset + idx]
      count++
      text += dict[idx]
    }
    prev = idx
  }
  return { text: text.trim(), conf: count ? score / count : 0 }
}

function lines(boxes) {
  const rows = []
  for (const b of boxes) {
    const row = rows.find(
      (r) => Math.abs(r[0].cy - b.cy) < 0.42 * Math.min(r[0].h, b.h),
    )
    if (row) row.push(b)
    else rows.push([b])
  }
  return rows.map((row) => {
    row.sort((a, b) => a.cx - b.cx)
    return {
      text: row.map((b) => b.text).join(' '),
      conf: Math.min(...row.map((b) => b.conf)),
    }
  })
}

export async function createReader(ort, load) {
  ort.env.wasm.numThreads = 1
  ort.env.wasm.proxy = false
  const [det, rec, dictFile] = await Promise.all(
    ['det.ort', 'rec.onnx', 'dict.txt'].map(load),
  )
  const dict = [
    '',
    ...new TextDecoder().decode(dictFile).split(/\r?\n/).filter(Boolean),
  ]
  const opts = {
    executionProviders: ['wasm'],
    enableCpuMemArena: false,
    enableMemPattern: false,
  }
  const detector = await ort.InferenceSession.create(det, opts)
  const reader = await ort.InferenceSession.create(rec, opts)
  async function predict(model, input) {
    return (await model.run({ [model.inputNames[0]]: input }))[
      model.outputNames[0]
    ]
  }
  return async function recognize(src, progress = () => {}) {
    const scale = Math.min(1.5, 960 / Math.max(src.width, src.height))
    const round = (d) => Math.max(32, Math.round((d * scale) / 32) * 32)
    const w = round(src.width),
      h = round(src.height)
    const mask = await predict(detector, tensor(ort, src, w, h))
    const all = regions(mask.data, w, h, src)
    const boxes = []
    const limit = Math.min(all.length, 85)
    for (const [i, box] of all.slice(0, limit).entries()) {
      const rw = Math.min(
        960,
        Math.max(96, Math.ceil((48 * box.w) / box.h / 16) * 16),
      )
      const prediction = await predict(reader, tensor(ort, src, rw, 48, box))
      const line = decode(prediction, dict)
      if (line.text && line.conf > 0.23) boxes.push({ ...box, ...line })
      progress(i + 1, limit)
    }
    let blue = 0,
      dark = 0
    for (let i = 0; i < src.data.length; i += 16) {
      const [r, g, b] = [src.data[i], src.data[i + 1], src.data[i + 2]]
      if (r + g + b < 525) dark++
      if (b > r + 46 && b > g + 25 && r < 135) blue++
    }
    return {
      rows: lines(boxes),
      truncated: all.length > limit,
      ink: blue > 80 && blue / dark > 0.04,
    }
  }
}
