import * as ort from './vendor/ort.wasm.min.mjs'
import { createReader } from './ocr.js'

const assets = new URL('./vendor/', import.meta.url)
ort.env.wasm.wasmPaths = assets.href
let reader
async function load(file) {
  const response = await fetch(new URL(file, assets))
  if (!response.ok) throw new Error('无法读取本地模型')
  return new Uint8Array(await response.arrayBuffer())
}
self.onmessage = async ({ data }) => {
  try {
    reader ??= await createReader(ort, load)
    const result = await reader(data, (i, total) => postMessage({ i, total }))
    postMessage({ result })
  } catch (e) {
    postMessage({ error: true })
  }
}
