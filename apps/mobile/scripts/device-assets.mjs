import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const modules = fileURLToPath(new URL('../../../node_modules/', import.meta.url));
const dest = fileURLToPath(new URL('../public/device-ai/runtime/', import.meta.url));
mkdirSync(dest, { recursive: true });
const copy = (pkg, name, to = name) => copyFileSync(join(modules, pkg, name), join(dest, to));
for (const name of ['ort.wasm.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  copy('onnxruntime-web/dist', name);
}
for (const name of ['tesseract.min.js', 'worker.min.js']) copy('tesseract.js/dist', name);
for (const variant of ['', '-simd', '-relaxedsimd']) {
  copy('tesseract.js-core', 'tesseract-core' + variant + '-lstm.wasm.js');
}
copy('@tesseract.js-data/eng/4.0.0_best_int', 'eng.traineddata.gz');
