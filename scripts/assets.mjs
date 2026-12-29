import { copyFileSync, mkdirSync } from 'node:fs'
const out = 'dist/vendor/'
mkdirSync(out, { recursive: true })
const files = {
  'pdf-lib/dist/pdf-lib.min.js': 'pdf.min.js',
  'onnxruntime-web/dist/ort.wasm.min.mjs': 'ort.wasm.min.mjs',
  'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs':
    'ort-wasm-simd-threaded.mjs',
  'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm':
    'ort-wasm-simd-threaded.wasm',
  'pdfmarkdown-ppocrv5-models/detection/PP-OCRv5_mobile_det_infer.ort':
    'det.ort',
  'pdfmarkdown-ppocrv5-models/recognition/PP-OCRv5_mobile_rec_infer.onnx':
    'rec.onnx',
  'pdfmarkdown-ppocrv5-models/recognition/ppocrv5_dict.txt': 'dict.txt',
  'pdfmarkdown-ppocrv5-models/LICENSE': 'PaddleOCR-LICENSE.txt',
  'onnxruntime-web/README.md': 'onnx-readme.txt',
  'pdf-lib/LICENSE.md': 'pdf-lib-LICENSE.txt',
}
for (const [path, target] of Object.entries(files))
  copyFileSync('node_modules/' + path, out + target)
copyFileSync('scripts/onnxruntime-LICENSE.txt', out + 'onnxruntime-LICENSE.txt')
