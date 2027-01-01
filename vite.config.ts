import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Path of the project site on GitHub Pages. */
const base = process.env.BASE_PATH ?? '/radiosat/'

// Public address of the live counter (code in live/). The page needs it at build time, in its security policy too.
const LIVE = (process.env.VITE_LIVE_URL ||= 'wss://radiosat-live.pages.dev')

/** Writes sw.js with the exact list of files of this build. */
function serviceWorker(): Plugin {
  return {
    name: 'radiosat-service-worker',
    apply: 'build',
    closeBundle() {
      const dist = join(import.meta.dirname, 'dist')
      // A policy without the address blocks the counter without any visible error.
      if (!readFileSync(join(dist, 'index.html'), 'utf8').includes(`connect-src 'self' https: ${LIVE};`)) throw new Error('index.html: the policy does not allow the live counter')
      const files = (readdirSync(dist, { recursive: true, withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dist, join(entry.parentPath, entry.name)))
        .filter((file) => file !== 'sw.js' && !file.startsWith('.') && !file.startsWith('data/c/') && file !== 'data/index.json' && !file.startsWith('splash/') && !file.endsWith('.map'))
        .sort()
      const hash = createHash('sha256')
      for (const file of files) hash.update(file).update(readFileSync(join(dist, file)))
      const source = readFileSync(join(import.meta.dirname, 'src/sw.js'), 'utf8')
      writeFileSync(join(dist, 'sw.js'), source
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files.map((file) => (file === 'index.html' ? './' : file)))))
    },
  }
}

export default defineConfig({
  base,
  // Shown in Settings, to know which version a phone is running.
  define: { __BUILD__: JSON.stringify(new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).slice(0, 16)) },
  plugins: [react(), serviceWorker()],
  build: { target: 'safari17', assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
} as Parameters<typeof defineConfig>[0])
