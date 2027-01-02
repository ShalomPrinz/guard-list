// In-memory stand-in for `@upstash/redis`, covering the calls api/kv.ts makes. Values round-trip
// through JSON, as the real REST client serializes them. api/kv.test.ts uses it too.
const store = new Map<string, string>()
const hashes = new Map<string, Map<string, string>>()
const lists = new Map<string, unknown[]>()

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export function resetFakeRedis(): void {
  store.clear()
  hashes.clear()
  lists.clear()
}

// Redis glob over a key list: `*` matches anything and, as in Redis, `\x` matches a plain x.
function matchKeys(pattern: string): string[] {
  const re = new RegExp(
    '^' +
      pattern.replace(/\\(.)|[^\\]/g, (char, escaped?: string) =>
        char === '*' ? '.*' : (escaped ?? char).replace(/[^\p{L}\p{N}]/u, '\\$&'),
      ) +
      '$',
  )
  return [...store.keys(), ...hashes.keys(), ...lists.keys()].filter((k) => re.test(k))
}

type Queued = () => Promise<unknown>

export class Redis {
  constructor(_opts?: unknown) {}

  async get<T>(key: string): Promise<T | null> {
    const raw = store.get(key)
    return raw === undefined ? null : (JSON.parse(raw) as T)
  }

  async set(key: string, value: unknown, opts?: { nx?: boolean }): Promise<'OK' | null> {
    if (opts?.nx && store.has(key)) return null
    store.set(key, JSON.stringify(clone(value)))
    return 'OK'
  }

  async mset(values: Record<string, unknown>): Promise<'OK'> {
    for (const [key, value] of Object.entries(values)) store.set(key, JSON.stringify(clone(value)))
    return 'OK'
  }

  async del(...keys: string[]): Promise<number> {
    return keys.filter((k) => store.delete(k) || hashes.delete(k) || lists.delete(k)).length
  }

  async keys(pattern: string): Promise<string[]> {
    return matchKeys(pattern)
  }

  async mget<T>(...keys: string[]): Promise<(T | null)[]> {
    return Promise.all(keys.map((k) => this.get<T>(k)))
  }

  async hset(key: string, fields: Record<string, unknown>): Promise<number> {
    const hash = hashes.get(key) ?? new Map<string, string>()
    let added = 0
    for (const [f, v] of Object.entries(fields)) {
      if (!hash.has(f)) added++
      hash.set(f, JSON.stringify(clone(v)))
    }
    hashes.set(key, hash)
    return added
  }

  async hsetnx(key: string, field: string, value: unknown): Promise<0 | 1> {
    if (hashes.get(key)?.has(field)) return 0
    await this.hset(key, { [field]: value })
    return 1
  }

  async hdel(key: string, ...fields: string[]): Promise<number> {
    const hash = hashes.get(key)
    if (!hash) return 0
    const removed = fields.filter((f) => hash.delete(f)).length
    if (hash.size === 0) hashes.delete(key)
    return removed
  }

  async hexists(key: string, field: string): Promise<number> {
    return hashes.get(key)?.has(field) ? 1 : 0
  }

  async hgetall<T>(key: string): Promise<T | null> {
    const hash = hashes.get(key)
    if (!hash) return null
    return Object.fromEntries([...hash].map(([f, v]) => [f, JSON.parse(v)])) as T
  }

  // Null when none of the fields is there, as the real client answers.
  async hmget<T>(key: string, ...fields: string[]): Promise<T | null> {
    const hash = hashes.get(key)
    if (!fields.some((f) => hash?.has(f))) return null
    return Object.fromEntries(fields.map((f) => [f, JSON.parse(hash?.get(f) ?? 'null')])) as T
  }

  async hincrby(key: string, field: string, by: number): Promise<number> {
    const next = Number(hashes.get(key)?.get(field) ?? 0) + by
    void this.hset(key, { [field]: next })
    return next
  }

  async rpush(key: string, ...values: unknown[]): Promise<number> {
    const list = [...(lists.get(key) ?? []), ...clone(values)]
    lists.set(key, list)
    return list.length
  }

  async lrange(key: string, start: number, end: number): Promise<unknown[]> {
    return (lists.get(key) ?? []).slice(start, end === -1 ? undefined : end + 1)
  }

  // Kept for good: no test waits for a key to expire.
  async expire(key: string, _seconds: number): Promise<0 | 1> {
    return matchKeys(key).length > 0 ? 1 : 0
  }

  // Nothing gets in between its calls, as every method but hsetnx does its work synchronously.
  multi() {
    return this.pipeline((queued) => Promise.all(queued.map((run) => run())))
  }

  // Queues any of the methods above and runs them in order on exec, as one Upstash request would.
  pipeline(
    runAll = (queued: Queued[]) =>
      queued.reduce<Promise<unknown[]>>(
        async (acc, run) => [...(await acc), await run()],
        Promise.resolve([]),
      ),
  ) {
    const queued: Queued[] = []
    const pipe = new Proxy({} as Record<string, unknown>, {
      get: (_t, name: string) => {
        if (name === 'exec') return () => runAll(queued)
        return (...args: unknown[]) => {
          const method = (this as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[
            name
          ]
          queued.push(() => method.apply(this, args))
          return pipe
        }
      },
    })
    return pipe
  }
}
