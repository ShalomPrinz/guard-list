import { defineConfig, createLogger, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'crypto'
import { readFileSync, readdirSync } from 'fs'
import path from 'path'

const logger = createLogger()
const loggerError = logger.error.bind(logger)
logger.error = (msg, options) => {
  if (msg.includes('http proxy error') && msg.includes('ECONNREFUSED')) return
  loggerError(msg, options)
}

/**
 * Writes the list of a build's files into its page, for the service worker to keep them together
 * (docs/ARCHITECTURE.md, "Offline"). The hash makes a changed icon or manifest a new release too.
 */
function listAppFiles(): Plugin {
  return {
    name: 'list-app-files',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const built = Object.keys(bundle ?? {}).filter((file) => !/\.(html|map)$/.test(file))
        const fixed = readdirSync('public').filter((file) => file !== 'push-worker.js')
        const hash = createHash('sha256')
        for (const file of fixed) hash.update(readFileSync(path.join('public', file)))
        return [
          {
            tag: 'script',
            attrs: {
              type: 'application/json',
              id: 'app-files',
              'data-public': hash.digest('hex').slice(0, 12),
            },
            children: JSON.stringify([...built, ...fixed].map((file) => `/${file}`)),
            injectTo: 'head',
          },
        ]
      },
    },
  }
}

export default defineConfig({
  customLogger: logger,
  plugins: [react(), listAppFiles()],
  server: {
    proxy: {
      '/api/kv': 'http://localhost:3001',
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // Playwright owns e2e/; vitest would otherwise collect its *.spec.ts files.
    exclude: ['**/node_modules/**', 'e2e/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/logic/**', 'src/**/storage/**', 'src/services/**'],
      thresholds: { lines: 90 },
    },
  },
})
