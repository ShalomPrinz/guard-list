// Node module hook: points api/kv.ts's two Upstash imports at the in-memory fakes beside it.
const fakes = {
  '@upstash/redis': new URL('./fake-redis.ts', import.meta.url).href,
  '@upstash/ratelimit': new URL('./fake-ratelimit.ts', import.meta.url).href,
}

export async function resolve(specifier, context, next) {
  if (specifier in fakes) return { url: fakes[specifier], shortCircuit: true }
  return next(specifier, context)
}
