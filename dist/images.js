import { LIMIT } from './logic.js'
export function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
export function encode(el, type = 'image/png', quality = 0.96) {
  return new Promise((resolve, reject) =>
    el.toBlob(
      (f) => (f ? resolve(f) : reject(new Error('图像编码失败'))),
      type,
      quality,
    ),
  )
}
// Check dimensions before decoding common encodings and again on the
// decoded bitmap, including files with metadata and extended JPEG headers.
export function dimensions(bytes) {
  const dv = new DataView(bytes)
  if (bytes.byteLength < 30) return null
  const marker = dv.getUint32(0)
  if (marker === 0x89504e47) return [dv.getUint32(16), dv.getUint32(20)]
  if (marker === 0x52494646 && dv.getUint32(8) === 0x57454250) {
    const type = dv.getUint32(12)
    if (type === 0x56503858) {
      const u24 = (i) => dv.getUint16(i, true) + dv.getUint8(i + 2) * 65536
      return [1 + u24(24), 1 + u24(27)]
    }
    if (type === 0x56503820)
      return [dv.getUint16(26, true) & 16383, dv.getUint16(28, true) & 16383]
    if (type === 0x5650384c) {
      const packed = dv.getUint32(21, true)
      return [(packed & 16383) + 1, ((packed >>> 14) & 16383) + 1]
    }
  }
  if (dv.getUint16(0) === 0xffd8) {
    let i = 2
    while (i + 9 < bytes.byteLength && dv.getUint8(i) === 255) {
      const tag = dv.getUint8(i + 1)
      if (tag === 255) {
        i++
        continue
      }
      if (tag >= 192 && tag <= 207 && ![196, 200, 204].includes(tag))
        return [dv.getUint16(i + 7), dv.getUint16(i + 5)]
      if (tag === 218) break
      i += 2 + dv.getUint16(i + 2)
    }
  }
  return null
}
function checkSize(w, h) {
  if (w * h > LIMIT.pixels || w > 24000 || h > 24000 || Math.min(w, h) < 20)
    throw new Error('宽高须在 20 至 24000 像素之间，最多 3200 万像素')
}
export async function checkedBitmap(file) {
  const dims = dimensions(await file.slice(0, 131072).arrayBuffer())
  if (dims) checkSize(...dims)
  const img = await createImageBitmap(file)
  try {
    checkSize(img.width, img.height)
  } catch (err) {
    img.close()
    throw err
  }
  return img
}
export function render(src, deg, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height))
  const w = Math.max(1, Math.round(src.width * scale)),
    h = Math.max(1, Math.round(src.height * scale))
  const target = deg % 180 ? canvas(h, w) : canvas(w, h)
  const c = target.getContext('2d', { alpha: false, willReadFrequently: true })
  c.fillStyle = 'white'
  c.fillRect(0, 0, target.width, target.height)
  c.translate(target.width / 2, target.height / 2)
  c.rotate((deg * Math.PI) / 180)
  c.imageSmoothingQuality = 'high'
  c.drawImage(src, -w / 2, -h / 2, w, h)
  return target
}
export async function pixels(file, angle) {
  const img = await checkedBitmap(file)
  try {
    const el = render(img, angle, 1800)
    return el.getContext('2d').getImageData(0, 0, el.width, el.height)
  } finally {
    img.close()
  }
}
export async function pdfImage(file) {
  const array = new Uint8Array(await file.arrayBuffer())
  const jpeg = array[0] === 255 && array[1] === 216
  const png = array[0] === 137 && array[1] === 80
  // APP1 / PNG eXIf can contain orientation or location metadata.
  const prefix = new TextDecoder('latin1').decode(array.subarray(0, 262144))
  if (jpeg && !prefix.includes('Exif') && !prefix.includes('xap/1.0'))
    return { type: 'image/jpeg', bytes: array }
  if (png && !prefix.includes('eXIf') && !prefix.includes('acTL'))
    return { type: 'image/png', bytes: array }
  const img = await checkedBitmap(file)
  try {
    const el = render(img, 0, Math.min(Math.max(img.width, img.height), 12000))
    const type = png ? 'image/png' : 'image/jpeg'
    const result = await encode(el, type, 0.975)
    el.width = 1
    return { type, bytes: new Uint8Array(await result.arrayBuffer()) }
  } finally {
    img.close()
  }
}
let worker
export function recognize(data, update) {
  return new Promise((resolve, reject) => {
    worker ??= new Worker(new URL('./worker.js', import.meta.url), {
      type: 'module',
    })
    const fail = () => {
      clearTimeout(timer)
      worker?.terminate()
      worker = null
      reject(new Error('本地文字识别失败，可手动填写或重试'))
    }
    const timer = setTimeout(fail, 120000)
    worker.onerror = fail
    worker.onmessage = ({ data: d }) => {
      if (d.error) return fail()
      if (d.result) {
        clearTimeout(timer)
        resolve(d.result)
      } else update(d.i, d.total)
    }
    worker.postMessage(data, [data.data.buffer])
  })
}
