// Serves the real api/kv.ts handler on :3001 (where Vite proxies /api/kv) with Redis faked in
// memory, so e2e specs run the true request checks and actions without Upstash.
import { createServer } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { register } from 'node:module'

register('./hooks.mjs', import.meta.url)
process.env.UPSTASH_KV_GUARD_APP_KV_REST_API_URL = 'http://fake-redis.invalid'
process.env.UPSTASH_KV_GUARD_APP_KV_REST_API_TOKEN = 'e2e'

const { default: handler } = await import('../../api/kv.ts')
const { Redis } = await import('@upstash/redis')
const redis = new Redis({ url: '', token: '' })

const PORT = 3001

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks)
}

// `/__store?key=` lets a spec read or seed one Redis key directly (GET reads, a hash too, PUT writes the JSON
// body); every other path goes to the handler.
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://localhost:${PORT}`)
    const body = await readBody(req)
    if (url.pathname === '/__store') {
      const key = url.searchParams.get('key') ?? ''
      if (req.method === 'PUT') await redis.set(key, JSON.parse(body.toString()))
      res.setHeader('content-type', 'application/json')
      const value = (await redis.get(key)) ?? (await redis.hgetall(key))
      res.end(JSON.stringify({ value }))
      return
    }
    // All specs come from one address, so each call gets its own and the limit per address stays out of it
    const headers = new Headers({ 'x-forwarded-for': crypto.randomUUID() })
    for (const [k, v] of Object.entries(req.headers)) {
      if (v) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
    }
    const webRes = await handler(
      new Request(url, {
        method: req.method,
        headers,
        body: body.length ? body : undefined,
      }),
    )
    res.statusCode = webRes.status
    webRes.headers.forEach((val, key) => res.setHeader(key, val))
    res.end(Buffer.from(await webRes.arrayBuffer()))
  } catch (err) {
    console.error('[e2e-kv]', err)
    res.statusCode = 500
    res.end()
  }
})

server.listen(PORT, () => console.log(`[e2e-kv] fake KV API on http://localhost:${PORT}/api/kv`))
