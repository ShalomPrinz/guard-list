import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
}

/** Builds the app as Vercel does; the dev server of the other specs keeps nothing for offline. */
export function buildRelease(dir: string): void {
  execFileSync('npx', ['vite', 'build', '--outDir', dir, '--emptyOutDir'], { stdio: 'pipe' })
}

/** The release after the one in `from`: its script has a new name, and the saved groups' title says so. */
export function makeNextRelease(from: string, to: string): void {
  cpSync(from, to, { recursive: true })
  const assets = path.join(to, 'assets')
  const script = readdirSync(assets).find((file) => file.endsWith('.js'))!
  const page = path.join(to, 'index.html')
  writeFileSync(page, readFileSync(page, 'utf8').split(script).join('index-next.js'))
  const code = readFileSync(path.join(assets, script), 'utf8')
  writeFileSync(path.join(assets, script), code.split('קבוצות שמורות').join('קבוצות בגרסה הבאה'))
  renameSync(path.join(assets, script), path.join(assets, 'index-next.js'))
}

/** The release from before the app opened offline: no list of files, and a worker for notifications alone. */
export function makeOldRelease(from: string, to: string): void {
  cpSync(from, to, { recursive: true })
  const page = path.join(to, 'index.html')
  const html = readFileSync(page, 'utf8').replace(/<script[^>]*id="app-files".*?<\/script>/s, '')
  writeFileSync(page, html)
  const worker = "self.addEventListener('install', () => self.skipWaiting())"
  writeFileSync(path.join(to, 'push-worker.js'), worker)
}

/**
 * up: answers. down: no connection. hang: takes the request and never answers, as a weak signal does.
 * hangScript: does so for the script alone.
 */
export type Signal = 'up' | 'down' | 'hang' | 'hangScript'

/** A stand-in for the live site: one release at a time, any unknown address answered with its page. */
export class Site {
  signal: Signal = 'up'
  /** A file the release should have and the server doesn't. */
  missing = ''

  private server = createServer((req, res) => {
    const { pathname } = new URL(req.url!, this.url)
    if (this.signal === 'down') return void req.socket.destroy()
    if (this.signal === 'hang' || (this.signal === 'hangScript' && pathname.endsWith('.js'))) return
    if (pathname.startsWith('/api/')) {
      const { method, headers } = req
      const api = httpRequest({ port: 3001, path: req.url, method, headers }, (answer) => {
        res.writeHead(answer.statusCode!, answer.headers)
        answer.pipe(res)
      })
      req.pipe(api)
      return
    }
    const file = path.join(this.release, pathname)
    const isFile = pathname !== '/' && pathname !== this.missing && existsSync(file)
    const shown = isFile ? pathname : '/index.html'
    res.writeHead(200, {
      'content-type': TYPES[path.extname(shown)],
      'cache-control': 'public, max-age=0, must-revalidate',
      vary: 'Origin',
    })
    res.end(readFileSync(path.join(this.release, shown)))
  })

  constructor(public release: string) {}

  async open(): Promise<void> {
    await new Promise<void>((resolve) => this.server.listen(0, resolve))
  }

  get url(): string {
    return `http://localhost:${(this.server.address() as AddressInfo | null)?.port ?? 0}`
  }

  close(): void {
    this.server.closeAllConnections()
    this.server.close()
  }
}
