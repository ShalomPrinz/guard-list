// In-memory stand-in for `@upstash/redis`, covering the calls api/kv.ts makes. Values round-trip
// through JSON, as the real REST client serializes them.
const store = new Map<string, string>()

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

// Redis glob over a key list; api/kv.ts only ever ends a pattern with `*`.
function matchKeys(pattern: string): string[] {
  const re = new RegExp(
    '^' + pattern.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*/g, '.*') + '$',
  )
  return [...store.keys()].filter((k) => re.test(k))
}

export class Redis {
  constructor(_opts?: unknown) {}

  async get<T>(key: string): Promise<T | null> {
    const raw = store.get(key)
    return raw === undefined ? null : (JSON.parse(raw) as T)
  }

  async set(key: string, value: unknown): Promise<'OK'> {
    store.set(key, JSON.stringify(clone(value)))
    return 'OK'
  }

  async del(...keys: string[]): Promise<number> {
    return keys.filter((k) => store.delete(k)).length
  }

  async keys(pattern: string): Promise<string[]> {
    return matchKeys(pattern)
  }

  async mget<T>(...keys: string[]): Promise<(T | null)[]> {
    return Promise.all(keys.map((k) => this.get<T>(k)))
  }

  pipeline() {
    const queued: string[] = []
    const pipe = {
      get: (key: string) => {
        queued.push(key)
        return pipe
      },
      exec: () => this.mget(...queued),
    }
    return pipe
  }
}
