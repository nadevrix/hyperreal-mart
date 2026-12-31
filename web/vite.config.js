import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'

/** Hosts do not compress 3D models, so the build does it. See src/fetch.js. */
const pack = { name: 'pack-models', apply: 'build', closeBundle() {
  for (const dir of ['dist/store', 'dist/people']) for (const f of readdirSync(dir)) if (/\.(glb|bin)$/.test(f)) { const p = join(dir, f); writeFileSync(p + '.pack', gzipSync(readFileSync(p), { level: 9 })); rmSync(p) }
} }

/** Python for the browser, served from the same place as the page. See src/exam.worker.js. */
const python = { name: 'python', buildStart() { mkdirSync('public/py', { recursive: true }); for (const f of ['pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) copyFileSync('node_modules/pyodide/' + f, 'public/py/' + f) } }

export default defineConfig({
  plugins: [python, pack],
  worker: { format: 'es' },
  server: { port: 5191, strictPort: true, fs: { allow: ['..'] } },
  build: { chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 },
})
