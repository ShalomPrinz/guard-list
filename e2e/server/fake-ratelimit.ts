// Stand-in for `@upstash/ratelimit`: every caller passes, except an IP starting with `throttled`,
// which a spec sends as X-Forwarded-For to see the app's 429 handling.
export class Ratelimit {
  static slidingWindow(_tokens: number, _window: string) {
    return {}
  }

  constructor(_opts?: unknown) {}

  async limit(identifier: string): Promise<{ success: boolean }> {
    return { success: !identifier.startsWith('throttled') }
  }
}
