import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// vi.hoisted ensures kvMock is defined before the vi.mock factory executes
const kvMock = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  keys: vi.fn(),
  scan: vi.fn(),
  pipeline: vi.fn(),
  hset: vi.fn(),
  hsetnx: vi.fn(),
  hdel: vi.fn(),
  hexists: vi.fn(),
  hgetall: vi.fn(),
  hmget: vi.fn(),
  lrange: vi.fn(),
  multi: vi.fn(),
}));

const ratelimitMock = vi.hoisted(() => ({
  limit: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock("@upstash/redis", () => ({
  Redis: vi.fn().mockImplementation(() => kvMock),
}));

vi.mock("@upstash/ratelimit", () => {
  const RatelimitMock = vi.fn().mockImplementation(() => ratelimitMock);
  RatelimitMock.slidingWindow = vi.fn().mockReturnValue({});
  return { Ratelimit: RatelimitMock };
});

import { Redis } from "@upstash/redis";
import handler from "./kv";
import { Redis as FakeRedis, resetFakeRedis } from "../e2e/server/fake-redis";

// ── helpers ────────────────────────────────────────────────────────────────────

interface ReqOpts {
  method?: string;
  contentType?: string | false; // false = omit header entirely
  contentLength?: number;
  origin?: string | null; // null = omit header
  xForwardedFor?: string;
}

// An address of its own for each request, so that a long test never meets the limit per address.
let lastAddress = 0;

function makeReq(body: unknown, opts: ReqOpts = {}): Request {
  const {
    method = "POST",
    contentType = "application/json",
    contentLength,
    origin,
    xForwardedFor,
  } = opts;

  const headers = new Headers();
  if (contentType !== false) headers.set("content-type", contentType);
  if (contentLength !== undefined) headers.set("content-length", String(contentLength));
  if (origin !== undefined && origin !== null) headers.set("origin", origin);
  headers.set("x-forwarded-for", xForwardedFor ?? `test-${++lastAddress}`);

  return new Request("http://localhost/api/kv", {
    method,
    headers,
    body: method !== "GET" ? JSON.stringify(body) : undefined,
  });
}

// ── tests ──────────────────────────────────────────────────────────────────────

describe("api/kv database", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("connects with the prefixed names even when the plain ones are set", async () => {
    vi.stubEnv("KV_REST_API_URL", "https://archived.upstash.io");
    vi.stubEnv("KV_REST_API_TOKEN", "archived-token");
    vi.stubEnv("UPSTASH_KV_GUARD_APP_KV_REST_API_URL", "https://live.upstash.io");
    vi.stubEnv("UPSTASH_KV_GUARD_APP_KV_REST_API_TOKEN", "live-token");
    vi.mocked(Redis).mockClear();
    vi.resetModules();

    await import("./kv");

    expect(vi.mocked(Redis).mock.calls).toEqual([
      [{ url: "https://live.upstash.io", token: "live-token" }],
    ]);
  });
});

describe("api/kv handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ALLOWED_ORIGIN;
    delete process.env.VERCEL_URL;
    kvMock.get.mockResolvedValue(null);
    kvMock.set.mockResolvedValue("OK");
    kvMock.del.mockResolvedValue(1);
    kvMock.keys.mockResolvedValue([]);
    kvMock.scan.mockResolvedValue([0, []]);
    kvMock.pipeline.mockReturnValue({
      get: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    });
    ratelimitMock.limit.mockResolvedValue({ success: true });
  });

  // ── method check ──────────────────────────────────────────────────────────
  describe("method check", () => {
    it("rejects GET with 405", async () => {
      const res = await handler(makeReq({}, { method: "GET" }));
      expect(res.status).toBe(405);
    });
  });

  // ── origin check ─────────────────────────────────────────────────────────
  describe("origin check", () => {
    it("rejects absent Origin header when ALLOWED_ORIGIN is set", async () => {
      process.env.ALLOWED_ORIGIN = "https://myapp.vercel.app";
      // no origin header → origin header value is null → should be rejected
      const res = await handler(
        makeReq({ action: "get", username: "alice", key: "alice:ns:id" }, { origin: null }),
      );
      expect(res.status).toBe(403);
    });

    it("rejects mismatched origin when ALLOWED_ORIGIN is set", async () => {
      process.env.ALLOWED_ORIGIN = "https://myapp.vercel.app";
      const res = await handler(
        makeReq(
          { action: "get", username: "alice", key: "alice:ns:id" },
          { origin: "https://attacker.com" },
        ),
      );
      expect(res.status).toBe(403);
    });

    it("allows matching origin when ALLOWED_ORIGIN is set", async () => {
      process.env.ALLOWED_ORIGIN = "https://myapp.vercel.app";
      const res = await handler(
        makeReq(
          { action: "get", username: "alice", key: "alice:ns:id" },
          { origin: "https://myapp.vercel.app" },
        ),
      );
      expect(res.status).toBe(200);
    });

    it("allows any origin when ALLOWED_ORIGIN is not set", async () => {
      // no env var, no origin header — should pass through
      const res = await handler(makeReq({ action: "get", username: "alice", key: "alice:ns:id" }));
      expect(res.status).toBe(200);
    });
  });

  // ── rate limit check ─────────────────────────────────────────────────────
  describe("rate limit check", () => {
    const from = (ip: string, body: Record<string, unknown>) =>
      handler(makeReq({ username: "alice", ...body }, { xForwardedFor: ip }));
    const read = { action: "get", key: "alice:ns:id" };

    it("counts in memory, with no Redis command, and frees the address a minute later", async () => {
      vi.useFakeTimers({ now: new Date("2026-12-30T10:00:00Z") });
      try {
        for (let i = 0; i < 60; i++) expect((await from("1.1.1.1", read)).status).toBe(200);
        kvMock.get.mockClear();
        const refused = await from("1.1.1.1", read);
        expect(refused.status).toBe(429);
        expect(await refused.json()).toEqual({ error: "Too many requests" });
        expect(kvMock.get).not.toHaveBeenCalled();
        expect((await from("2.2.2.2", read)).status).toBe(200);
        vi.advanceTimersByTime(60_000);
        expect((await from("1.1.1.1", read)).status).toBe(200);
        expect(ratelimitMock.limit).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it.each([
      { action: "deviceClaim", deviceId: "d1" },
      { action: "rawGet", key: "device:alice" },
      { action: "rawSet", key: "device:alice", value: "d1" },
      { action: "guestSubmit", targetUsername: "alice", text: "שלום", author: "אבי" },
    ])("keeps the Redis limiter for $action", async (body) => {
      expect((await from("3.3.3.3", body)).status).toBe(200);
      expect(ratelimitMock.limit.mock.calls).toEqual([["3.3.3.3"]]);
      ratelimitMock.limit.mockResolvedValue({ success: false });
      expect((await from("3.3.3.3", body)).status).toBe(429);
    });
  });

  // ── content-type check ───────────────────────────────────────────────────
  describe("content-type check", () => {
    it("rejects missing content-type with 415", async () => {
      const res = await handler(
        makeReq({ action: "get", username: "alice", key: "alice:ns:id" }, { contentType: false }),
      );
      expect(res.status).toBe(415);
    });

    it("rejects wrong content-type (text/plain) with 415", async () => {
      const res = await handler(
        makeReq(
          { action: "get", username: "alice", key: "alice:ns:id" },
          { contentType: "text/plain" },
        ),
      );
      expect(res.status).toBe(415);
    });

    it("accepts application/json with charset", async () => {
      const res = await handler(
        makeReq(
          { action: "get", username: "alice", key: "alice:ns:id" },
          { contentType: "application/json; charset=utf-8" },
        ),
      );
      expect(res.status).toBe(200);
    });
  });

  // ── content-length check ─────────────────────────────────────────────────
  describe("content-length check", () => {
    it("rejects content-length > 65536 with 413", async () => {
      const res = await handler(
        makeReq(
          { action: "get", username: "alice", key: "alice:ns:id" },
          { contentLength: 65_537 },
        ),
      );
      expect(res.status).toBe(413);
    });

    it("allows content-length at the limit (65536)", async () => {
      const res = await handler(
        makeReq(
          { action: "get", username: "alice", key: "alice:ns:id" },
          { contentLength: 65_536 },
        ),
      );
      expect(res.status).toBe(200);
    });

    it("allows missing content-length header (defaults to 0)", async () => {
      const res = await handler(makeReq({ action: "get", username: "alice", key: "alice:ns:id" }));
      expect(res.status).toBe(200);
    });
  });

  // ── username validation & normalization ──────────────────────────────────
  describe("username normalization", () => {
    it("accepts username with leading/trailing whitespace (trims before namespace check)", async () => {
      // "  alice  " trims to "alice" → expectedPrefix is "alice:" → key matches
      const res = await handler(
        makeReq({ action: "get", username: "  alice  ", key: "alice:ns:id" }),
      );
      expect(res.status).toBe(200);
    });

    it("accepts uppercase username (lowercases before namespace check)", async () => {
      // "ALICE" lowercases to "alice" → expectedPrefix is "alice:" → key matches
      const res = await handler(makeReq({ action: "get", username: "ALICE", key: "alice:ns:id" }));
      expect(res.status).toBe(200);
    });

    it("rejects username shorter than 2 chars after trimming", async () => {
      const res = await handler(makeReq({ action: "get", username: "a", key: "a:ns:id" }));
      expect(res.status).toBe(400);
    });

    it("rejects username containing colon (namespace separator)", async () => {
      const res = await handler(
        makeReq({ action: "get", username: "ali:ce", key: "ali:ce:ns:id" }),
      );
      expect(res.status).toBe(400);
    });

    it("rejects username containing glob wildcard *", async () => {
      const res = await handler(
        makeReq({ action: "get", username: "alice*", key: "alice*:ns:id" }),
      );
      expect(res.status).toBe(400);
    });

    it("rejects username containing glob character ?", async () => {
      const res = await handler(makeReq({ action: "get", username: "ali?e", key: "ali?e:ns:id" }));
      expect(res.status).toBe(400);
    });
  });

  // ── list action — suffix glob injection ──────────────────────────────────
  describe("list action — suffix glob injection prevention", () => {
    it("allows safe alphanumeric suffix", async () => {
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "alice:schedules:" }),
      );
      expect(res.status).toBe(200);
    });

    it("allows empty suffix (list all keys for user)", async () => {
      const res = await handler(makeReq({ action: "list", username: "alice", prefix: "alice:" }));
      expect(res.status).toBe(200);
    });

    it("rejects suffix containing * wildcard with 400", async () => {
      const res = await handler(makeReq({ action: "list", username: "alice", prefix: "alice:*" }));
      expect(res.status).toBe(400);
    });

    it("rejects suffix containing ? with 400", async () => {
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "alice:sche?ules:" }),
      );
      expect(res.status).toBe(400);
    });

    it("rejects suffix containing [ with 400", async () => {
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "alice:[abc" }),
      );
      expect(res.status).toBe(400);
    });

    it("rejects list prefix outside caller namespace with 403", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "bob:schedules:" }),
      );
      expect(res.status).toBe(403);
      warn.mockRestore();
    });

    it("returns keys matching prefix in response body", async () => {
      kvMock.keys.mockResolvedValueOnce(["alice:schedules:1", "alice:schedules:2"]);
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "alice:schedules:" }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { keys: string[] };
      expect(body.keys).toEqual(["alice:schedules:1", "alice:schedules:2"]);
      expect(kvMock.keys).toHaveBeenCalledWith("alice:schedules:*");
    });

    it("calls kv.keys with the prefix pattern including wildcard suffix", async () => {
      kvMock.keys.mockResolvedValueOnce(["alice:schedules:3"]);
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "alice:schedules:" }),
      );
      expect(res.status).toBe(200);
      expect(kvMock.keys).toHaveBeenCalledTimes(1);
      expect(kvMock.keys).toHaveBeenCalledWith("alice:schedules:*");
    });

    it("returns empty keys array when keys finds nothing", async () => {
      kvMock.keys.mockResolvedValueOnce([]);
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "alice:schedules:" }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { keys: string[] };
      expect(body.keys).toEqual([]);
    });
  });

  // ── namespace violation logging ───────────────────────────────────────────
  describe("namespace violation logging", () => {
    it("logs ip, username, and key on get namespace violation", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const res = await handler(
        makeReq(
          { action: "get", username: "alice", key: "bob:ns:id" },
          { xForwardedFor: "1.2.3.4" },
        ),
      );
      expect(res.status).toBe(403);
      expect(warn).toHaveBeenCalledWith(
        "[kv] namespace violation",
        expect.objectContaining({ ip: "1.2.3.4", username: "alice", key: "bob:ns:id" }),
      );
      warn.mockRestore();
    });

    it("logs on set namespace violation", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const res = await handler(
        makeReq({ action: "set", username: "alice", key: "bob:ns:id", value: {} }),
      );
      expect(res.status).toBe(403);
      expect(warn).toHaveBeenCalledWith(
        "[kv] namespace violation",
        expect.objectContaining({ username: "alice", key: "bob:ns:id" }),
      );
      warn.mockRestore();
    });

    it("logs on del namespace violation", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const res = await handler(makeReq({ action: "del", username: "alice", key: "bob:ns:id" }));
      expect(res.status).toBe(403);
      expect(warn).toHaveBeenCalledWith(
        "[kv] namespace violation",
        expect.objectContaining({ username: "alice", key: "bob:ns:id" }),
      );
      warn.mockRestore();
    });

    it("logs on list namespace violation", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const res = await handler(
        makeReq({ action: "list", username: "alice", prefix: "bob:schedules:" }),
      );
      expect(res.status).toBe(403);
      expect(warn).toHaveBeenCalledWith(
        "[kv] namespace violation",
        expect.objectContaining({ username: "alice", key: "bob:schedules:" }),
      );
      warn.mockRestore();
    });
  });

  // ── rawGet / rawSet key validation ───────────────────────────────────────
  describe("rawGet / rawSet key validation", () => {
    it("allows valid device: key for rawGet", async () => {
      kvMock.get.mockResolvedValue("token123");
      const res = await handler(makeReq({ action: "rawGet", key: "device:alice" }));
      expect(res.status).toBe(200);
      const data = (await res.json()) as { value: string };
      expect(data.value).toBe("token123");
    });

    it("rejects non-device key for rawGet with 400", async () => {
      const res = await handler(makeReq({ action: "rawGet", key: "alice:schedule:s1" }));
      expect(res.status).toBe(400);
    });

    it("allows valid device: key for rawSet", async () => {
      const res = await handler(makeReq({ action: "rawSet", key: "device:alice", value: "token" }));
      expect(res.status).toBe(200);
    });

    it("rejects non-device key for rawSet with 400", async () => {
      const res = await handler(makeReq({ action: "rawSet", key: "alice:schedule:s1", value: {} }));
      expect(res.status).toBe(400);
    });

    it("rejects rawGet key with glob chars in device suffix", async () => {
      const res = await handler(makeReq({ action: "rawGet", key: "device:*" }));
      expect(res.status).toBe(400);
    });

    it('rejects rawGet key that is just "device:" with empty suffix', async () => {
      // RAW_KEY_RE requires {1,128} chars after "device:", empty suffix fails
      const res = await handler(makeReq({ action: "rawGet", key: "device:" }));
      expect(res.status).toBe(400);
    });
  });

  // ── mget action ────────────────────────────────────────────────────────────
  describe("mget action", () => {
    it("rejects an empty keys array with 400", async () => {
      const res = await handler(makeReq({ action: "mget", username: "alice", keys: [] }));
      expect(res.status).toBe(400);
      expect(kvMock.pipeline).not.toHaveBeenCalled();
    });

    it("rejects more than 100 keys with 400", async () => {
      const keys = Array.from({ length: 101 }, (_, i) => `alice:k${i}`);
      const res = await handler(makeReq({ action: "mget", username: "alice", keys }));
      expect(res.status).toBe(400);
      expect(kvMock.pipeline).not.toHaveBeenCalled();
    });

    it("rejects a key outside the user namespace with 403", async () => {
      const res = await handler(
        makeReq({ action: "mget", username: "alice", keys: ["alice:a", "bob:b"] }),
      );
      expect(res.status).toBe(403);
      expect(kvMock.pipeline).not.toHaveBeenCalled();
    });

    it("reads each key through the pipeline and returns values in input order", async () => {
      const get = vi.fn().mockReturnThis();
      kvMock.pipeline.mockReturnValueOnce({
        get,
        exec: vi.fn().mockResolvedValue(["one", null, { n: 3 }]),
      });

      const res = await handler(
        makeReq({ action: "mget", username: "alice", keys: ["alice:a", "alice:b", "alice:c"] }),
      );

      expect(res.status).toBe(200);
      expect(((await res.json()) as { values: unknown[] }).values).toEqual(["one", null, { n: 3 }]);
      expect(get.mock.calls.map((c) => c[0])).toEqual(["alice:a", "alice:b", "alice:c"]);
    });
  });

  // ── listGuestCitations action ──────────────────────────────────────────────
  describe("listGuestCitations action", () => {
    it("returns citations sorted by submittedAt descending with limit", async () => {
      const sub1 = { id: "id1", text: "quote1", author: "author1", submittedAt: 1000 };
      const sub2 = { id: "id2", text: "quote2", author: "author2", submittedAt: 2000 };
      const sub3 = { id: "id3", text: "quote3", author: "author3", submittedAt: 1500 };
      kvMock.keys.mockResolvedValue([
        "alice:guestCitations:id1",
        "alice:guestCitations:id2",
        "alice:guestCitations:id3",
      ]);
      kvMock.pipeline.mockReturnValueOnce({
        get: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([sub1, sub2, sub3]),
      });

      const res = await handler(
        makeReq({ action: "listGuestCitations", username: "alice", limit: 5 }),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as { citations: (typeof sub1)[] };
      expect(body.citations).toEqual([sub2, sub3, sub1]);
    });

    it("returns limited number of citations", async () => {
      const submissions = Array.from({ length: 10 }, (_, i) => ({
        id: `id${i}`,
        text: `quote${i}`,
        author: `author${i}`,
        submittedAt: 10000 - i * 1000,
      }));
      kvMock.keys.mockResolvedValue(submissions.map((_, i) => `alice:guestCitations:id${i}`));
      kvMock.pipeline.mockReturnValueOnce({
        get: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(submissions),
      });

      const res = await handler(
        makeReq({ action: "listGuestCitations", username: "alice", limit: 3 }),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as { citations: (typeof submissions)[0][] };
      expect(body.citations).toHaveLength(3);
    });

    it("returns default limit 5 when limit not provided", async () => {
      const submissions = Array.from({ length: 10 }, (_, i) => ({
        id: `id${i}`,
        text: `quote${i}`,
        author: `author${i}`,
        submittedAt: 10000 - i * 1000,
      }));
      kvMock.keys.mockResolvedValue(submissions.map((_, i) => `alice:guestCitations:id${i}`));
      kvMock.pipeline.mockReturnValueOnce({
        get: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(submissions),
      });

      const res = await handler(makeReq({ action: "listGuestCitations", username: "alice" }));

      expect(res.status).toBe(200);
      const body = (await res.json()) as { citations: (typeof submissions)[0][] };
      expect(body.citations).toHaveLength(5);
    });

    it("returns empty array when no keys found", async () => {
      kvMock.keys.mockResolvedValue([]);

      const res = await handler(
        makeReq({ action: "listGuestCitations", username: "alice", limit: 5 }),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as { citations: unknown[] };
      expect(body.citations).toEqual([]);
    });

    it("filters out null values from pipeline results", async () => {
      const sub1 = { id: "id1", text: "quote1", author: "author1", submittedAt: 1000 };
      const sub2 = { id: "id2", text: "quote2", author: "author2", submittedAt: 2000 };
      kvMock.keys.mockResolvedValue([
        "alice:guestCitations:id1",
        "alice:guestCitations:id2",
        "alice:guestCitations:id3",
      ]);
      kvMock.pipeline.mockReturnValueOnce({
        get: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([sub1, sub2, null]),
      });

      const res = await handler(
        makeReq({ action: "listGuestCitations", username: "alice", limit: 5 }),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as { citations: (typeof sub1)[] };
      expect(body.citations).toEqual([sub2, sub1]);
    });

    it("enforces minimum limit of 1", async () => {
      const sub1 = { id: "id1", text: "quote1", author: "author1", submittedAt: 1000 };
      kvMock.keys.mockResolvedValue(["alice:guestCitations:id1"]);
      kvMock.pipeline.mockReturnValueOnce({
        get: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([sub1]),
      });

      const res = await handler(
        makeReq({ action: "listGuestCitations", username: "alice", limit: 0 }),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as { citations: (typeof sub1)[] };
      expect(body.citations).toHaveLength(1);
    });

    it("enforces maximum limit of 100", async () => {
      const submissions = Array.from({ length: 150 }, (_, i) => ({
        id: `id${i}`,
        text: `quote${i}`,
        author: `author${i}`,
        submittedAt: 150000 - i * 1000,
      }));
      kvMock.keys.mockResolvedValue(submissions.map((_, i) => `alice:guestCitations:id${i}`));
      kvMock.pipeline.mockReturnValueOnce({
        get: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue(submissions),
      });

      const res = await handler(
        makeReq({ action: "listGuestCitations", username: "alice", limit: 500 }),
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as { citations: (typeof submissions)[0][] };
      expect(body.citations).toHaveLength(100);
    });
  });

  // ── group actions ─────────────────────────────────────────────────────────
  // These tests specifically verify the fix for FUNCTION_INVOCATION_FAILED:
  // @upstash/redis auto-deserializes JSON on kv.get, so members are already
  // a native string[] — never call JSON.parse on them.
  describe("groupCreate action", () => {
    it("returns 400 when user is already in a group", async () => {
      kvMock.get.mockResolvedValue("grp_existing");
      const res = await handler(makeReq({ action: "groupCreate", username: "alice" }));
      expect(res.status).toBe(400);
    });

    it("creates group and stores members as native array (not JSON string)", async () => {
      kvMock.get.mockResolvedValue(null); // not in a group
      const res = await handler(makeReq({ action: "groupCreate", username: "alice" }));
      expect(res.status).toBe(200);
      const body = (await res.json()) as { groupId: string };
      expect(typeof body.groupId).toBe("string");
      // Must store a native array — never JSON.stringify
      expect(kvMock.set).toHaveBeenCalledWith(expect.stringMatching(/^group:grp_.*:members$/), [
        "alice",
      ]);
    });

    it("stores share:groupId under username namespace", async () => {
      kvMock.get.mockResolvedValue(null);
      const res = await handler(makeReq({ action: "groupCreate", username: "alice" }));
      expect(res.status).toBe(200);
      const body = (await res.json()) as { groupId: string };
      expect(kvMock.set).toHaveBeenCalledWith("alice:share:groupId", body.groupId);
    });
  });

  describe("groupJoin action", () => {
    it("returns 400 when groupId is missing", async () => {
      const res = await handler(makeReq({ action: "groupJoin", username: "alice" }));
      expect(res.status).toBe(400);
    });

    it("returns 400 when user is already in a group", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve("grp_1");
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupJoin", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("Already in a group");
    });

    it("returns 404 when group does not exist", async () => {
      kvMock.get.mockResolvedValue(null); // not in a group and no members key
      const res = await handler(
        makeReq({ action: "groupJoin", username: "alice", groupId: "grp_missing" }),
      );
      expect(res.status).toBe(404);
    });

    it("appends user to members and returns ok — members stored as native array not JSON string", async () => {
      // Upstash auto-deserializes: kv.get returns a native string[], not a JSON string
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve(null);
        if (key === "group:grp_1:members") return Promise.resolve(["bob"]);
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupJoin", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(200);
      // Must store native array — if JSON.parse were called on ['bob'] it would throw
      expect(kvMock.set).toHaveBeenCalledWith("group:grp_1:members", ["bob", "alice"]);
      expect(kvMock.set).toHaveBeenCalledWith("alice:share:groupId", "grp_1");
    });

    it("handles Hebrew username in members array", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "שלום:share:groupId") return Promise.resolve(null);
        if (key === "group:grp_hebrew:members") return Promise.resolve(["בוב"]);
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupJoin", username: "שלום", groupId: "grp_hebrew" }),
      );
      expect(res.status).toBe(200);
      expect(kvMock.set).toHaveBeenCalledWith("group:grp_hebrew:members", ["בוב", "שלום"]);
    });
  });

  describe("groupLeave action", () => {
    it("returns 400 when groupId is missing", async () => {
      const res = await handler(makeReq({ action: "groupLeave", username: "alice" }));
      expect(res.status).toBe(400);
    });

    it("returns 403 when user is not in the specified group", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve("grp_other");
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupLeave", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(403);
    });

    it("removes user from members array and deletes groupId — members stored as native array", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve("grp_1");
        if (key === "group:grp_1:members") return Promise.resolve(["alice", "bob"]);
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupLeave", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(200);
      // Must store native array without alice
      expect(kvMock.set).toHaveBeenCalledWith("group:grp_1:members", ["bob"]);
      expect(kvMock.del).toHaveBeenCalledWith("alice:share:groupId");
    });

    it("succeeds even when group members key is missing", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve("grp_1");
        return Promise.resolve(null); // no members key
      });
      const res = await handler(
        makeReq({ action: "groupLeave", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(200);
      expect(kvMock.del).toHaveBeenCalledWith("alice:share:groupId");
    });
  });

  describe("groupGetMembers action", () => {
    it("returns 400 when groupId is missing", async () => {
      const res = await handler(makeReq({ action: "groupGetMembers", username: "alice" }));
      expect(res.status).toBe(400);
    });

    it("returns 403 when user is not in the specified group", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve("grp_other");
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupGetMembers", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(403);
    });

    it("returns members array as-is from Upstash (auto-deserialized native array)", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve("grp_1");
        if (key === "group:grp_1:members") return Promise.resolve(["alice", "bob", "carol"]);
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupGetMembers", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { members: string[] };
      expect(body.members).toEqual(["alice", "bob", "carol"]);
    });

    it("returns 404 when group members key is missing", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "alice:share:groupId") return Promise.resolve("grp_1");
        return Promise.resolve(null);
      });
      const res = await handler(
        makeReq({ action: "groupGetMembers", username: "alice", groupId: "grp_1" }),
      );
      expect(res.status).toBe(404);
    });
  });

  // ── crossSet action — groupInvitation checks ─────────────────────────────
  describe("crossSet action — groupInvitation checks", () => {
    const crossSetBody = (overrides: Record<string, unknown> = {}) => ({
      action: "crossSet",
      username: "alice",
      targetUsername: "bob",
      key: "share:groupInvitation",
      value: { groupId: "grp_1", fromUsername: "alice", sentAt: 1000 },
      ...overrides,
    });

    it("returns 404 when target user has no device key", async () => {
      kvMock.get.mockResolvedValue(null); // no device key for bob
      const res = await handler(makeReq(crossSetBody()));
      expect(res.status).toBe(404);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("User not found");
    });

    it("returns 422 when target user is already in a group", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "device:bob") return Promise.resolve("device-token"); // user exists
        if (key === "bob:share:groupId") return Promise.resolve("grp_existing");
        return Promise.resolve(null);
      });
      const res = await handler(makeReq(crossSetBody()));
      expect(res.status).toBe(422);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("Target already in a group");
    });

    it("returns 409 when target already has a pending invitation", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "device:bob") return Promise.resolve("device-token");
        if (key === "bob:share:groupId") return Promise.resolve(null);
        if (key === "bob:share:groupInvitation") return Promise.resolve({ fromUsername: "carol" });
        return Promise.resolve(null);
      });
      const res = await handler(makeReq(crossSetBody()));
      expect(res.status).toBe(409);
    });

    it("returns 200 when target exists, not in group, no pending invitation", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "device:bob") return Promise.resolve("device-token");
        return Promise.resolve(null);
      });
      const res = await handler(makeReq(crossSetBody()));
      expect(res.status).toBe(200);
    });

    it("returns 200 when target username contains a space (Hebrew name with space)", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "device:יהונתן כהן") return Promise.resolve("device-token");
        return Promise.resolve(null);
      });
      const res = await handler(makeReq(crossSetBody({ targetUsername: "יהונתן כהן" })));
      expect(res.status).toBe(200);
    });

    it("returns 200 when target username is Hebrew without a space", async () => {
      kvMock.get.mockImplementation((key: string) => {
        if (key === "device:יהונתן") return Promise.resolve("device-token");
        return Promise.resolve(null);
      });
      const res = await handler(makeReq(crossSetBody({ targetUsername: "יהונתן" })));
      expect(res.status).toBe(200);
    });

    it("rawSet accepts Hebrew username with space for device registration", async () => {
      const res = await handler(
        makeReq({ action: "rawSet", key: "device:יהונתן כהן", value: "token" }),
      );
      expect(res.status).toBe(200);
    });

    it("rawGet accepts Hebrew username with space for device lookup", async () => {
      kvMock.get.mockResolvedValue("device-token");
      const res = await handler(makeReq({ action: "rawGet", key: "device:יהונתן כהן" }));
      expect(res.status).toBe(200);
    });
  });

  // ── unknown action ────────────────────────────────────────────────────────
  describe("unknown action", () => {
    it("returns 400 for unrecognized action", async () => {
      const res = await handler(makeReq({ action: "deleteAll", username: "alice" }));
      expect(res.status).toBe(400);
    });
  });
});

// Runs the handler on the in-memory Redis the e2e server uses, so the actions' commands really execute.
const fake = new FakeRedis();

function useFakeRedis() {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ALLOWED_ORIGIN;
    delete process.env.VERCEL_URL;
    ratelimitMock.limit.mockResolvedValue({ success: true });
    resetFakeRedis();
    for (const name of [
      "get",
      "set",
      "del",
      "keys",
      "hset",
      "hsetnx",
      "hdel",
      "hexists",
      "hgetall",
      "hmget",
      "lrange",
    ]) {
      const method = (fake as unknown as Record<string, (...a: unknown[]) => unknown>)[name];
      (kvMock as unknown as Record<string, ReturnType<typeof vi.fn>>)[name].mockImplementation(
        (...args: unknown[]) => method.apply(fake, args),
      );
    }
    kvMock.pipeline.mockImplementation(() => fake.pipeline());
    kvMock.multi.mockImplementation(() => fake.multi());
  });
}

/** A pipeline of the fake Redis that notes the name of every command it is given. */
function counted(pipe: Record<string, unknown>, commands: string[]) {
  const noting: Record<string, unknown> = new Proxy(pipe, {
    get: (target, name: string) => {
      const command = target[name] as (...args: unknown[]) => unknown;
      if (name === "exec") return command;
      return (...args: unknown[]) => {
        commands.push(name);
        command(...args);
        return noting;
      };
    },
  });
  return noting;
}

async function call(body: Record<string, unknown>) {
  const res = await handler(makeReq(body));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

// ── device claim ──────────────────────────────────────────────────────────────
describe("deviceClaim action", () => {
  useFakeRedis();

  async function claim(deviceId: unknown, move = false, username = "dana") {
    const { status, body } = await call({ action: "deviceClaim", username, deviceId, move });
    return body.status ?? status;
  }

  it("registers a free name, which then has no move", async () => {
    expect(await claim("phone-a", false, " Dana ")).toBe("registered");
    expect(await fake.get("device:dana")).toBe("phone-a");
    expect(await claim("phone-b")).toBe("blocked");
    expect(await claim("phone-b", true)).toBe("blocked");
    expect(await claim("phone-a")).toBe("connected");
    expect(await fake.get("device:dana")).toBe("phone-a");
  });

  it("knows the device a name is registered to, without spending the move", async () => {
    await fake.set("device:dana", "phone-a");
    expect(await claim("phone-a")).toBe("connected");
    expect(await claim("phone-a", true)).toBe("connected");
    expect(await claim("phone-b")).toBe("movable");
  });

  it("asks before moving an existing name, and moves it once", async () => {
    await fake.set("device:דנה כהן", "phone-a");
    expect(await claim("phone-b", false, "דנה כהן")).toBe("movable");
    expect(await fake.get("device:דנה כהן")).toBe("phone-a");
    expect(await claim("phone-b", true, "דנה כהן")).toBe("connected");
    expect(await fake.get("device:דנה כהן")).toBe("phone-b");
    expect(await claim("phone-b", false, "דנה כהן")).toBe("connected");
    expect(await claim("phone-c", true, "דנה כהן")).toBe("blocked");
    expect(await claim("phone-a", true, "דנה כהן")).toBe("blocked");
  });

  it("gives the one move to one of two devices racing for it", async () => {
    await fake.set("device:dana", "phone-a");
    const answers = await Promise.all([claim("phone-b", true), claim("phone-c", true)]);
    expect([...answers].sort()).toEqual(["blocked", "connected"]);
    const winner = answers[0] === "connected" ? "phone-b" : "phone-c";
    expect(await fake.get("device:dana")).toBe(winner);
  });

  it("finishes on a retry a move that was cut off halfway", async () => {
    await fake.set("device:dana", "phone-a");
    let failed = false;
    kvMock.set.mockImplementation((key: string, value: unknown, opts?: { nx?: boolean }) => {
      if (key === "device:dana" && !opts?.nx && !failed) {
        failed = true;
        return Promise.reject(new Error("Redis down"));
      }
      return fake.set(key, value, opts);
    });
    expect(await claim("phone-b", true)).toBe(500);
    expect(await fake.get("device:dana")).toBe("phone-a");
    expect(await claim("phone-c", true)).toBe("blocked");
    expect(await claim("phone-b")).toBe("connected");
    expect(await fake.get("device:dana")).toBe("phone-b");
  });

  it("keeps the move spent when the user deletes their backup", async () => {
    await fake.set("device:dana", "phone-a");
    await claim("phone-b", true);
    await call({ action: "clearUserData", username: "dana" });
    expect(await claim("phone-c", true)).toBe("blocked");
  });

  it("holds the backup off for 24 hours in the call that removes it", async () => {
    await fake.set("dana:groups:g1", {});
    await call({ action: "clearUserData", username: "dana" });
    expect((await fake.keys("dana:*")).sort()).toEqual([
      "dana:backupSuspendedUntil",
      "dana:prefs:noBackup",
    ]);
    const { body } = await call({ action: "checkBackupSuspension", username: "dana" });
    expect(body.suspended).toBe(true);
    expect(body.suspendedUntil).toBeGreaterThan(Date.now() + 23.9 * 60 * 60 * 1000);
  });

  it.each([[undefined], [""], [7], ["x".repeat(129)]])("rejects the device id %s", async (id) => {
    expect(await claim(id)).toBe(400);
    expect(await fake.keys("*")).toEqual([]);
  });
});

// ── shared citation collections ───────────────────────────────────────────────
describe("collection actions", () => {
  useFakeRedis();

  async function create(username = "alice") {
    const { body } = await call({ action: "collectionCreate", username });
    return body.token as string;
  }

  const cite = (id: string, text = "text") => ({
    id,
    text,
    author: "א. כהן",
    usedInListIds: ["x"],
  });

  it("creates a collection with a link token and the creator as its only member", async () => {
    const token = await create();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const { body } = await call({ action: "collectionSync", username: "alice", token });
    expect(body).toEqual({ citations: [], members: ["alice"], rejected: [] });
  });

  it("keeps the token out of every Redis key", async () => {
    const token = await create();
    const keys = await fake.keys("*");
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.some((k) => k.includes(token))).toBe(false);
  });

  it("joins by token, lists members in join order and answers the collection", async () => {
    const token = await create();
    await call({ action: "collectionSync", username: "alice", token, upserts: [cite("c1")] });
    const { status, body } = await call({ action: "collectionJoin", username: "Bob", token });
    expect(status).toBe(200);
    expect(body.members).toEqual(["alice", "bob"]);
    expect(body.citations).toEqual([
      { id: "c1", text: "text", author: "א. כהן", createdByUsername: "alice" },
    ]);
    await call({ action: "collectionJoin", username: "alice", token });
    const again = await call({ action: "collectionSync", username: "bob", token });
    expect(again.body.members).toEqual(["alice", "bob"]);
  });

  it("refuses a malformed token and an unknown one", async () => {
    expect((await call({ action: "collectionJoin", username: "bob", token: "short" })).status).toBe(
      400,
    );
    const unknown = "A".repeat(43);
    expect((await call({ action: "collectionJoin", username: "bob", token: unknown })).status).toBe(
      404,
    );
  });

  it("refuses a sync from someone who has not joined", async () => {
    const token = await create();
    const { status } = await call({
      action: "collectionSync",
      username: "eve",
      token,
      upserts: [cite("e1")],
    });
    expect(status).toBe(403);
    const { body } = await call({ action: "collectionSync", username: "alice", token });
    expect(body.citations).toEqual([]);
  });

  it("stamps the caller as author and stores only the shared fields", async () => {
    const token = await create();
    await call({ action: "collectionJoin", username: "bob", token });
    const forged = { ...cite("c1"), createdByUsername: "bob" };
    await call({ action: "collectionSync", username: "alice", token, upserts: [forged] });
    const { body } = await call({ action: "collectionSync", username: "bob", token });
    expect(body.citations).toEqual([
      { id: "c1", text: "text", author: "א. כהן", createdByUsername: "alice" },
    ]);
  });

  it("lets only the author edit or delete, skipping the rest of the changes' refusals", async () => {
    const token = await create();
    await call({ action: "collectionJoin", username: "bob", token });
    await call({
      action: "collectionSync",
      username: "alice",
      token,
      upserts: [cite("a1"), cite("a2")],
    });
    const { status, body } = await call({
      action: "collectionSync",
      username: "bob",
      token,
      upserts: [cite("a1", "hijacked"), cite("b1")],
      deletes: ["a2", "gone"],
    });
    expect(status).toBe(200);
    expect(body.rejected).toEqual(["a1", "a2"]);
    const texts = Object.fromEntries(
      (body.citations as { id: string; text: string }[]).map((c) => [c.id, c.text]),
    );
    expect(texts).toEqual({ a1: "text", a2: "text", b1: "text" });

    const own = await call({
      action: "collectionSync",
      username: "alice",
      token,
      upserts: [cite("a1", "edited")],
      deletes: ["a2"],
    });
    const after = (own.body.citations as { id: string; text: string }[]).map((c) => [c.id, c.text]);
    expect(Object.fromEntries(after)).toEqual({ a1: "edited", b1: "text" });
  });

  it("leaves the leaver's citations in the collection and shuts them out", async () => {
    const token = await create();
    await call({ action: "collectionJoin", username: "bob", token });
    await call({ action: "collectionSync", username: "bob", token, upserts: [cite("b1")] });
    expect((await call({ action: "collectionLeave", username: "bob", token })).body).toEqual({
      ok: true,
    });
    expect((await call({ action: "collectionSync", username: "bob", token })).status).toBe(403);
    const { body } = await call({ action: "collectionSync", username: "alice", token });
    expect(body.members).toEqual(["alice"]);
    expect((body.citations as { id: string }[]).map((c) => c.id)).toEqual(["b1"]);
  });

  it("keeps a collection whose last member left, so its link still joins", async () => {
    const token = await create();
    await call({ action: "collectionSync", username: "alice", token, upserts: [cite("a1")] });
    await call({ action: "collectionLeave", username: "alice", token });
    const { status, body } = await call({ action: "collectionJoin", username: "carol", token });
    expect(status).toBe(200);
    expect(body.members).toEqual(["carol"]);
    expect((body.citations as unknown[]).length).toBe(1);
  });

  it("moves an old group's members, arriving together, into one collection", async () => {
    await fake.set("alice:share:groupId", "grp_1");
    await fake.set("bob:share:groupId", "grp_1");
    const [a, b] = await Promise.all([
      call({ action: "collectionMigrate", username: "alice", groupId: "grp_1" }),
      call({ action: "collectionMigrate", username: "bob", groupId: "grp_1" }),
    ]);
    expect(a.status).toBe(200);
    expect(a.body.token).toBe(b.body.token);
    const { body } = await call({
      action: "collectionSync",
      username: "alice",
      token: a.body.token,
    });
    expect([...(body.members as string[])].sort()).toEqual(["alice", "bob"]);
    expect(await fake.get("alice:share:groupId")).toBe("grp_1");
  });

  it("refuses to move someone who is not in that group", async () => {
    await fake.set("alice:share:groupId", "grp_1");
    expect(
      (await call({ action: "collectionMigrate", username: "eve", groupId: "grp_1" })).status,
    ).toBe(403);
    expect(
      (await call({ action: "collectionMigrate", username: "alice", groupId: "grp_2" })).status,
    ).toBe(403);
    expect((await call({ action: "collectionMigrate", username: "alice" })).status).toBe(400);
  });

  it("refuses a malformed change list", async () => {
    const token = await create();
    const bad = [
      { upserts: "x" },
      { upserts: [{ id: "c1", text: "", author: "a" }] },
      { upserts: [{ id: "c1", text: "t", author: "a".repeat(121) }] },
      { deletes: [5] },
      { upserts: Array.from({ length: 501 }, (_, i) => cite(`c${i}`)) },
    ];
    for (const extra of bad) {
      const { status } = await call({
        action: "collectionSync",
        username: "alice",
        token,
        ...extra,
      });
      expect(status).toBe(400);
    }
  });

  it("logs a Redis failure and answers a generic 500", async () => {
    const token = await create();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    kvMock.pipeline.mockImplementation(() => ({
      hexists: vi.fn().mockReturnThis(),
      hgetall: vi.fn().mockReturnThis(),
      exec: vi.fn().mockRejectedValue(new Error("upstash down")),
    }));
    const { status, body } = await call({ action: "collectionSync", username: "alice", token });
    expect(status).toBe(500);
    expect(body).toEqual({ error: "Internal server error" });
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

// ── shared groups ─────────────────────────────────────────────────────────────
describe("usernames that would reach the app's own keys", () => {
  useFakeRedis();

  const COLLECTION = { action: "collectionSync", username: "alice" };

  // The second name is a glob in which Redis reads `\l` as a plain l.
  it.each(["col", " COL ", "co\\l"])("refuses %j, so shared citations survive it", async (name) => {
    const { token } = (await call({ action: "collectionCreate", username: "alice" })).body;
    const upserts = [{ id: "c1", text: "שלום", author: "אבי" }];
    await call({ ...COLLECTION, token, upserts });

    const list = await call({ action: "list", username: name, prefix: `${name.trim()}:` });
    const clear = await call({ action: "clearUserData", username: name });

    const { body } = await call({ ...COLLECTION, token });
    expect(body.citations).toHaveLength(1);
    expect([list.status, clear.status]).toEqual([400, 400]);
  });

  it("keeps every other name's registration when someone asks to be called device", async () => {
    await call({ action: "deviceClaim", username: "alice", deviceId: "d1" });
    const key = "device:alice";

    const read = await call({ action: "get", username: "device", key });
    const write = await call({ action: "set", username: "device", key, value: "thief" });
    await call({ action: "clearUserData", username: "device" });

    expect([read.status, write.status]).toEqual([400, 400]);
    expect((await call({ action: "rawGet", key })).body.value).toBe("d1");
  });

  // Every key literal in the source, so a new kind of key can't be added without reserving its name.
  const source = ["api/kv.ts", "api/_birthdayPush.ts", "api/birthday-push.ts"]
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  const INSIDE_OTHER_KEYS = ["share", "phone"]; // `{username}:share:…` and a shared group's hash fields
  const literals = [...source.matchAll(/["'`](\w+):[\w$]|prefix: "(\w+)/g)].map(
    (m) => m[1] ?? m[2],
  );
  const owned = [...new Set(literals)].filter((name) => !INSIDE_OTHER_KEYS.includes(name));

  it("finds the app's own keys in the source", () => {
    expect(owned.sort()).toEqual([
      "birthdayPush",
      "col",
      "device",
      "deviceMove",
      "group",
      "ratelimit",
      "sharedGroup",
      "sharedGroupInvite",
    ]);
  });

  it.each(owned)("reserves %s in every action that takes a username", async (name) => {
    const refused = [
      { action: "deviceClaim", username: name, deviceId: "d1" },
      { action: "clearUserData", username: name },
      { action: "sharedGroupCreate", username: name },
      { action: "guestSubmit", targetUsername: name, text: "שלום", author: "אבי" },
      { action: "crossSet", username: "alice", targetUsername: name, key: "share:groupInvitation" },
      { action: "crossRead", username: "alice", partnerUsername: name },
      { action: "invitationCancel", username: "alice", targetUsername: name },
    ];
    for (const body of refused) {
      const reply = await call(body);
      expect(reply.status).toBe(400);
      expect(reply.body.error).toMatch(/^Invalid (target|partner)?username$/i);
    }
  });

  it("still takes a name that only starts like a reserved one", async () => {
    const claim = { action: "deviceClaim", username: "colin", deviceId: "d1" };
    expect((await call(claim)).body.status).toBe("registered");
  });
});

describe("batch", () => {
  useFakeRedis();
  const batch = (body: Record<string, unknown>) =>
    call({ action: "batch", username: "alice", ...body });

  it("writes and deletes in two Redis commands, whatever it holds", async () => {
    const fake = new FakeRedis();
    await fake.set("alice:old:1", 1);
    await fake.set("alice:old:2", 2);
    const commands: string[] = [];
    kvMock.pipeline.mockImplementation(() => counted(fake.pipeline(), commands));
    const set = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [`alice:statistics:שומר ${i}`, { totalShifts: i }]),
    );
    expect(await batch({ set, del: ["alice:old:1", "alice:old:2"] })).toEqual({
      status: 200,
      body: { ok: true },
    });
    expect(commands).toEqual(["mset", "del"]);
    expect(ratelimitMock.limit).not.toHaveBeenCalled();
    expect(await fake.get("alice:statistics:שומר 7")).toEqual({ totalShifts: 7 });
    expect(await fake.keys("alice:old:*")).toEqual([]);
  });

  it("changes nothing when one key is another user's", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fake = new FakeRedis();
    await fake.set("bob:groups:1", "his");
    const mine = { "alice:groups:1": {} };
    for (const body of [
      { set: { ...mine, "bob:groups:1": "hers" } },
      { set: mine, del: ["bob:groups:1"] },
      { set: mine, del: ["device:alice"] },
      { set: mine, del: [7] },
    ]) {
      expect((await batch(body)).status).toBe(403);
    }
    expect(await fake.keys("*")).toEqual(["bob:groups:1"]);
    expect(await fake.get("bob:groups:1")).toBe("his");
    warn.mockRestore();
  });

  it.each([
    [{}],
    [{ set: {}, del: [] }],
    [{ set: [] }],
    [{ set: null }],
    [{ del: "alice:groups:1" }],
    [{ del: Array.from({ length: 501 }, (_, i) => `alice:groups:${i}`) }],
  ])("refuses %j", async (body) => {
    expect((await batch(body)).status).toBe(400);
  });
});

describe("shared group actions", () => {
  useFakeRedis();

  const SHARE = "s".repeat(43);
  const PHONE_A = "a".repeat(43);
  const PHONE_B = "b".repeat(43);
  const PHONE_C = "c".repeat(43);

  type Item = { key: string; value?: unknown; deleted?: boolean };

  const create = (extra: Record<string, unknown> = {}) =>
    call({
      action: "sharedGroupCreate",
      username: "alice",
      shareId: SHARE,
      key: PHONE_A,
      groupId: "g1",
      ...extra,
    });
  const sync = (key: string, extra: Record<string, unknown> = {}) =>
    call({ action: "sharedGroupSync", shareId: SHARE, key, ...extra });
  const send = (key: string, ...changes: Record<string, unknown>[]) => sync(key, { changes });
  const newInvite = async (key = PHONE_A) =>
    (await call({ action: "sharedGroupInvite", shareId: SHARE, key })).body.invite as string;
  const join = (invite: string, username = "Bob", key = PHONE_B) =>
    call({ action: "sharedGroupJoin", username, key, invite });

  /** Both phones in, with the group's name and one member there. */
  async function shared() {
    await create();
    await send(PHONE_A, member("m1", "דנה"), { key: "group", value: { name: "מחלקה 1" } });
    return (await join(await newInvite())).body;
  }
  const member = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
    key: `member:${id}`,
    value: { name },
    ...extra,
  });
  const itemsOf = (body: Record<string, unknown>) =>
    Object.fromEntries((body.items as Item[]).map((i) => [i.key, i.deleted ? "deleted" : i.value]));
  const wholeGroup = async (key = PHONE_A) => itemsOf((await sync(key)).body);

  describe("creating", () => {
    it("starts a group with the caller in it", async () => {
      expect(await create()).toEqual({ status: 200, body: { ok: true } });
      expect((await sync(PHONE_A)).body).toEqual({
        rev: 0,
        full: true,
        items: [],
        people: ["alice"],
      });
    });

    it("finds the same group when the answer was lost and the phone tries again", async () => {
      await create();
      await send(PHONE_A, member("m1", "דנה"));
      expect((await create()).body).toEqual({ ok: true });
      expect(await wholeGroup()).toEqual({ "member:m1": { name: "דנה" } });
    });

    it("never lets another phone in through the id", async () => {
      await create();
      expect((await create({ key: PHONE_B })).status).toBe(409);
      expect((await sync(PHONE_B)).status).toBe(403);
    });

    it("stores neither key nor invite, and nothing a username can reach", async () => {
      await create();
      const invite = await newInvite();
      await join(invite);
      const keys = await fake.keys("*");
      const stored = JSON.stringify([
        keys,
        await fake.hgetall(`sharedGroup:${SHARE}:head`),
        await fake.get(keys.find((k) => k.startsWith("sharedGroupInvite:"))!),
      ]);
      for (const secret of [PHONE_A, PHONE_B, invite]) expect(stored).not.toContain(secret);
      // Usernames are lowercased, so none has these keys in its namespace
      expect(keys.every((k) => k.split(":")[0] !== k.split(":")[0].toLowerCase())).toBe(true);
      await call({ action: "clearUserData", username: "sharedGroup" });
      expect((await sync(PHONE_A)).status).toBe(200);
    });

    it.each([
      [{ shareId: "short" }],
      [{ key: "short" }],
      [{ groupId: "" }],
      [{ groupId: "g".repeat(129) }],
      [{ username: "a:b" }],
    ])("refuses %s", async (bad) => {
      expect((await create(bad)).status).toBe(400);
    });
  });

  describe("inviting", () => {
    it("lets the first person in, with the whole group, and the others see them", async () => {
      const body = await shared();
      expect(body).toMatchObject({
        status: "joined",
        shareId: SHARE,
        groupId: "g1",
        full: true,
        people: ["alice", "bob"],
      });
      expect(itemsOf(body)).toEqual({ "member:m1": { name: "דנה" }, group: { name: "מחלקה 1" } });
      const { body: seen } = await sync(PHONE_A, { since: 2 });
      expect(seen).toEqual({ rev: 3, full: false, items: [], people: ["alice", "bob"] });
    });

    it("refuses anyone after that person", async () => {
      await create();
      const invite = await newInvite();
      await join(invite);
      expect((await join(invite, "eve", PHONE_C)).body).toEqual({ status: "used" });
      expect((await sync(PHONE_C)).status).toBe(403);
    });

    it("gives an invite two people open at once to one of them", async () => {
      await create();
      const invite = await newInvite();
      const answers = await Promise.all([join(invite), join(invite, "carol", PHONE_C)]);
      expect(answers.map((a) => a.body.status).sort()).toEqual(["joined", "used"]);
      expect((await sync(PHONE_A)).body.people).toHaveLength(2);
    });

    it("answers a second tap, or a retry after a lost answer, with the group again", async () => {
      await create();
      const invite = await newInvite();
      await join(invite);
      const { body } = await join(invite);
      expect(body).toMatchObject({ status: "alreadyIn", people: ["alice", "bob"], rev: 1 });
    });

    it("lets the same person in on a new phone, and lists them once", async () => {
      await create();
      const invite = await newInvite();
      await join(invite);
      await newInvite();
      const { body } = await join(invite, "bob", PHONE_C);
      expect(body).toMatchObject({ status: "joined", people: ["alice", "bob"] });
    });

    it("isn't used up when someone already in opens it", async () => {
      await create();
      const invite = await newInvite();
      expect((await join(invite, "alice", PHONE_A)).body.status).toBe("alreadyIn");
      expect((await join(invite)).body.status).toBe("joined");
    });

    it("cancels an unused invite when a new one is made", async () => {
      await create();
      const first = await newInvite();
      const second = await newInvite();
      expect((await join(first)).body).toEqual({ status: "cancelled" });
      expect((await join(second)).body.status).toBe("joined");
    });

    it("lets the one who joined invite another", async () => {
      await shared();
      const { body } = await join(await newInvite(PHONE_B), "carol", PHONE_C);
      expect(body.people).toEqual(["alice", "bob", "carol"]);
    });

    it("refuses an invite from outside, and one that never was", async () => {
      await create();
      const { status } = await call({ action: "sharedGroupInvite", shareId: SHARE, key: PHONE_B });
      expect(status).toBe(403);
      expect((await join("x".repeat(43))).body).toEqual({ status: "notFound" });
      expect((await join("short")).status).toBe(400);
    });
  });

  describe("syncing", () => {
    it("answers nothing new with one Redis command and without the Redis rate limiter", async () => {
      await shared();
      for (const mock of Object.values(kvMock)) mock.mockClear();
      ratelimitMock.limit.mockClear();
      const queued = vi.fn();
      kvMock.pipeline.mockImplementation(() => {
        const pipe = fake.pipeline() as Record<string, (...a: unknown[]) => unknown>;
        return new Proxy(pipe, {
          get: (target, name: string) => {
            if (name !== "exec") queued(name);
            return target[name];
          },
        });
      });
      expect((await sync(PHONE_A, { since: 3 })).body).toEqual({ rev: 3, full: false, items: [] });
      expect(queued.mock.calls).toEqual([["hmget"]]);
      for (const name of ["get", "hexists", "hgetall", "hmget", "lrange", "multi"] as const) {
        expect(kvMock[name]).not.toHaveBeenCalled();
      }
      expect(ratelimitMock.limit).not.toHaveBeenCalled();
    });

    it("sends only what changed since", async () => {
      const { rev } = await shared();
      await send(PHONE_B, member("m2", "יוסי"));
      const { body } = await sync(PHONE_A, { since: rev });
      expect(body).toEqual({
        rev: 4,
        full: false,
        items: [{ key: "member:m2", value: { name: "יוסי" } }],
      });
    });

    it("answers a change with the other's changes in the same call", async () => {
      const { rev } = await shared();
      await send(PHONE_B, { key: "list:l1", value: { name: "לילה" } });
      const { body } = await sync(PHONE_A, { since: rev, changes: [member("m2", "יוסי")] });
      expect(body.rev).toBe(5);
      expect(itemsOf(body)).toEqual({
        "list:l1": { name: "לילה" },
        "member:m2": { name: "יוסי" },
      });
    });

    it("keeps both people's changes made at the same moment to different things", async () => {
      await shared();
      await Promise.all([
        send(PHONE_A, member("m1", "דנה כהן")),
        send(PHONE_B, { key: "away:m1", value: { availability: "home" } }),
        send(PHONE_A, { key: "list:l1", value: { name: "א" } }),
        send(PHONE_B, { key: "list:l2", value: { name: "ב" } }),
      ]);
      expect(await wholeGroup()).toEqual({
        group: { name: "מחלקה 1" },
        "member:m1": { name: "דנה כהן" },
        "away:m1": { availability: "home" },
        "list:l1": { name: "א" },
        "list:l2": { name: "ב" },
      });
    });

    it("keeps the later edit of one thing, even when the earlier one arrives last", async () => {
      const { rev } = await shared();
      await send(PHONE_B, member("m5", "מאוחר", { age: 60_000 }));
      const { body } = await sync(PHONE_A, {
        since: rev,
        changes: [member("m5", "מוקדם", { age: 3_600_000 })],
      });
      expect(itemsOf(body)).toEqual({ "member:m5": { name: "מאוחר" } });
      await send(PHONE_A, member("m5", "אחרון"));
      expect((await wholeGroup(PHONE_B))["member:m5"]).toEqual({ name: "אחרון" });
    });

    it("tells a phone that was refused what the server has, though it saw it before", async () => {
      await shared();
      const { rev } = (await send(PHONE_B, member("m1", "מאוחר"))).body;
      const { body } = await sync(PHONE_A, {
        since: rev,
        changes: [member("m1", "ישן", { age: 9_000 })],
      });
      expect(body).toEqual({
        rev,
        full: false,
        items: [{ key: "member:m1", value: { name: "מאוחר" } }],
      });
    });

    it("never brings back a deleted item, however late or new the edit", async () => {
      const { rev } = await shared();
      await send(PHONE_B, { key: "member:m1", deleted: true, age: 5_000 });
      const { body } = await sync(PHONE_A, { since: rev, changes: [member("m1", "חזר")] });
      expect(itemsOf(body)).toEqual({ "member:m1": "deleted" });
      expect(await wholeGroup()).toEqual({ group: { name: "מחלקה 1" }, "member:m1": "deleted" });
      expect(JSON.stringify(await fake.hgetall(`sharedGroup:${SHARE}:items`))).not.toContain("דנה");
    });

    it("keeps a deletion that races an edit of the same thing", async () => {
      await shared();
      await Promise.all([
        send(PHONE_A, member("m1", "עריכה")),
        send(PHONE_B, { key: "member:m1", deleted: true }),
      ]);
      expect((await wholeGroup())["member:m1"]).toBe("deleted");
    });

    it("takes the same change twice, as after a lost answer", async () => {
      await shared();
      const change = { key: "member:m1", deleted: true };
      const first = await send(PHONE_A, change);
      const second = await send(PHONE_A, change);
      expect(second.body).toEqual(first.body);
    });

    it("sends the whole group to a phone that is ahead of the server", async () => {
      await shared();
      expect((await sync(PHONE_A, { since: 99 })).body).toMatchObject({ rev: 3, full: true });
    });

    it("lets nobody in without a phone's key, whatever their username", async () => {
      await shared();
      const outsider = { username: "alice", changes: [member("m9", "זר")] };
      expect((await sync(PHONE_C, outsider)).status).toBe(403);
      expect((await sync(PHONE_C, { username: "alice" })).status).toBe(403);
      expect(await wholeGroup()).not.toHaveProperty("member:m9");
    });

    it.each([
      [{ since: -1 }],
      [{ since: "3" }],
      [{ changes: "x" }],
      [{ changes: [null] }],
      [{ changes: [{ key: "member:m1" }] }],
      [{ changes: [{ key: "member:m1", value: "text" }] }],
      [{ changes: [{ key: "member:m1", value: [] }] }],
      [{ changes: [{ key: "-member:m1", value: {} }] }],
      [{ changes: [{ key: "null", value: {} }] }],
      [{ changes: [{ key: "group", deleted: true }] }],
      [{ changes: [{ key: "+", value: {} }] }],
      [{ changes: [{ key: "member:m1", value: {}, age: "1" }] }],
      [
        {
          changes: [
            { key: "list:1", value: {} },
            { key: "list:1", deleted: true },
          ],
        },
      ],
      [{ changes: Array.from({ length: 201 }, (_, i) => ({ key: `list:${i}`, value: {} })) }],
    ])("refuses %j and changes nothing", async (bad) => {
      await shared();
      const before = await wholeGroup();
      expect((await sync(PHONE_A, bad)).status).toBe(400);
      expect(await wholeGroup()).toEqual(before);
    });

    it("ends with the same group on both phones after many crossing changes", async () => {
      await shared();
      const phones = [PHONE_A, PHONE_B].map((key) => ({
        key,
        since: undefined as number | undefined,
        items: new Map<string, unknown>(),
      }));
      const run = async (phone: (typeof phones)[number], changes: unknown[]) => {
        const { body } = await sync(phone.key, { since: phone.since, changes });
        for (const i of body.items as Item[]) {
          phone.items.set(i.key, i.deleted ? "deleted" : i.value);
        }
        phone.since = body.rev as number;
      };
      for (let round = 0; round < 40; round++) {
        await Promise.all(
          phones.map((phone, p) =>
            run(phone, [
              {
                key: `member:${(round * (p + 1)) % 7}`,
                ...(round % 11 === p * 5 ? { deleted: true } : { value: { round, p } }),
                age: (round * 37) % 50,
              },
            ]),
          ),
        );
      }
      for (const phone of phones) await run(phone, []);
      const server = await wholeGroup();
      for (const phone of phones) expect(Object.fromEntries(phone.items)).toEqual(server);
    });
  });

  describe("leaving", () => {
    const leave = (key: string) => call({ action: "sharedGroupLeave", shareId: SHARE, key });

    it("shuts out only the phone that left", async () => {
      await shared();
      expect((await leave(PHONE_A)).body).toEqual({ ok: true });
      expect((await sync(PHONE_A)).status).toBe(403);
      const { body } = await sync(PHONE_B, { since: 3 });
      expect(body).toEqual({ rev: 4, full: false, items: [], people: ["bob"] });
      expect((await wholeGroup(PHONE_B))["member:m1"]).toEqual({ name: "דנה" });
      expect((await leave(PHONE_A)).body).toEqual({ ok: true });
      expect((await sync(PHONE_B)).body.rev).toBe(4);
    });

    it("deletes the group with the last phone, and its invites open nothing", async () => {
      await shared();
      const invite = await newInvite();
      await leave(PHONE_A);
      await leave(PHONE_B);
      expect(await fake.keys("sharedGroup:*")).toEqual([]);
      expect((await join(invite, "carol", PHONE_C)).body).toEqual({ status: "notFound" });
      expect((await sync(PHONE_A)).status).toBe(403);
    });
  });

  describe("limits", () => {
    const from = (ip: string, extra: Record<string, unknown> = {}) =>
      handler(
        makeReq(
          { action: "sharedGroupSync", shareId: SHARE, key: PHONE_A, ...extra },
          { xForwardedFor: ip },
        ),
      );

    it("stops an address that asks without end, for that minute alone", async () => {
      vi.useFakeTimers({ now: new Date("2026-12-30T10:00:00Z") });
      try {
        await create();
        for (let i = 0; i < 120; i++) expect((await from("9.9.9.9")).status).toBe(200);
        expect((await from("9.9.9.9")).status).toBe(429);
        expect((await from("8.8.8.8")).status).toBe(200);
        vi.advanceTimersByTime(60_000);
        expect((await from("9.9.9.9")).status).toBe(200);
      } finally {
        vi.useRealTimers();
      }
    });

    // Upstash bills each of these
    it("spends few Redis commands", async () => {
      await shared();
      const commands: string[] = [];
      kvMock.pipeline.mockImplementation(() => counted(fake.pipeline(), commands));
      kvMock.multi.mockImplementation(() => counted(fake.multi(), commands));
      const spent = async (phone: string, extra: Record<string, unknown>) => {
        commands.length = 0;
        kvMock.lrange.mockClear();
        await sync(phone, extra);
        const direct = kvMock.lrange.mock.calls.map(() => "lrange");
        return [...commands, ...direct].join(" ");
      };
      expect(await spent(PHONE_A, {})).toBe("hgetall hgetall");
      const { rev } = (await sync(PHONE_A)).body as { rev: number };
      expect(await spent(PHONE_A, { since: rev })).toBe("hmget");
      expect(await spent(PHONE_A, { since: rev, changes: [member("m1", "דנה")] })).toBe(
        "hmget hmget hset rpush hincrby lrange",
      );
      expect(await spent(PHONE_B, { since: rev })).toBe("hmget hmget lrange");
      expect(ratelimitMock.limit).not.toHaveBeenCalled();
    });

    it("counts changes apart from questions, in memory too", async () => {
      vi.useFakeTimers({ now: new Date("2026-12-30T11:00:00Z") });
      try {
        await create();
        const change = { changes: [member("m1", "דנה")] };
        for (let i = 0; i < 60; i++) expect((await from("9.9.9.9", change)).status).toBe(200);
        expect((await from("9.9.9.9", change)).status).toBe(429);
        expect((await from("9.9.9.9")).status).toBe(200);
        expect(ratelimitMock.limit).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it("checks the origin first", async () => {
      process.env.ALLOWED_ORIGIN = "https://myapp.vercel.app";
      expect((await create()).status).toBe(403);
    });

    it("logs a Redis failure and answers a generic 500", async () => {
      await create();
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      kvMock.pipeline.mockImplementation(() => {
        throw new Error("upstash down");
      });
      expect(await sync(PHONE_A)).toEqual({
        status: 500,
        body: { error: "Internal server error" },
      });
      expect(errorSpy).toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("refuses an action it doesn't know", async () => {
      expect((await call({ action: "sharedGroupNope", username: "alice" })).status).toBe(400);
    });
  });
});

describe("birthday notification actions", () => {
  useFakeRedis();

  const PHONE = {
    endpoint: "https://fcm.googleapis.com/fcm/send/phone-a",
    keys: {
      // The receiver's key of RFC 8291's example
      p256dh:
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      auth: "BTBZMqHH6r4Tts7J_aSIgg",
    },
  };
  const DANA = { groupId: "g1", memberId: "m1", name: "דנה", day: 29, month: 2 };
  const save = (extra: Record<string, unknown> = {}) =>
    call({ action: "birthdayPushSave", subscription: PHONE, birthdays: [DANA], ...extra });
  const savedPhones = async () =>
    Object.values((await fake.hgetall<Record<string, unknown>>("birthdayPush:phones")) ?? {});

  it("makes the key pair once and answers only its public half", async () => {
    const first = await call({ action: "birthdayPushKey" });
    const second = await call({ action: "birthdayPushKey" });

    const publicKey = first.body.publicKey as string;
    expect(Buffer.from(publicKey, "base64url")).toHaveLength(65);
    expect(first.body).toEqual({ publicKey });
    expect(second.body).toEqual(first.body);
    const stored = await fake.get<{ privateKey: string }>("birthdayPush:keyPair");
    expect(Buffer.from(stored!.privateKey, "base64url")).toHaveLength(32);
  });

  it("gives phones that ask first at the same moment one key", async () => {
    const replies = await Promise.all([1, 2, 3].map(() => call({ action: "birthdayPushKey" })));
    expect(new Set(replies.map((r) => r.body.publicKey)).size).toBe(1);
  });

  it("saves a phone with no username, and a later save replaces its whole list", async () => {
    await save();
    const yossi = { ...DANA, memberId: "m2", name: "יוסי" };
    expect((await save({ birthdays: [yossi] })).body).toEqual({ ok: true });
    expect(await savedPhones()).toEqual([{ subscription: PHONE, birthdays: [yossi] }]);
  });

  it("stores no field but those it needs", async () => {
    await save({
      subscription: { ...PHONE, expirationTime: null },
      birthdays: [{ ...DANA, year: 1999, note: "פרטי" }],
    });
    expect(await savedPhones()).toEqual([{ subscription: PHONE, birthdays: [DANA] }]);
  });

  it("removes everything of the phone, and only of that one", async () => {
    const other = { ...PHONE, endpoint: `${PHONE.endpoint}2` };
    await save();
    await save({ subscription: other });
    const remove = { action: "birthdayPushRemove", endpoint: PHONE.endpoint };

    expect((await call(remove)).body).toEqual({ ok: true });
    expect((await call(remove)).body).toEqual({ ok: true });
    expect(await savedPhones()).toEqual([{ subscription: other, birthdays: [DANA] }]);
  });

  it.each([
    "https://web.push.apple.com/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])("takes the push service %s", async (endpoint) => {
    expect((await save({ subscription: { ...PHONE, endpoint } })).status).toBe(200);
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/a",
    "https://fcm.googleapis.com:8443/a",
    "https://user:pass@fcm.googleapis.com/a",
    "https://fcm.googleapis.com.evil.com/a",
    "https://evil.com/?https://fcm.googleapis.com/",
    "https://evilpush.apple.com/a",
    "https://169.254.169.254/latest",
    "https://localhost/a",
    "not a url",
    `https://fcm.googleapis.com/${"a".repeat(1024)}`,
    7,
  ])("refuses to send to %s", async (endpoint) => {
    expect((await save({ subscription: { ...PHONE, endpoint } })).status).toBe(400);
    expect((await call({ action: "birthdayPushRemove", endpoint })).status).toBe(400);
    expect(await savedPhones()).toEqual([]);
  });

  it.each([
    { subscription: undefined },
    { subscription: { endpoint: PHONE.endpoint } },
    { subscription: { ...PHONE, keys: { ...PHONE.keys, auth: "short" } } },
    // The right length, but no point of the curve
    { subscription: { ...PHONE, keys: { ...PHONE.keys, p256dh: `B${"A".repeat(86)}` } } },
    { birthdays: undefined },
    { birthdays: Array(301).fill(DANA) },
    { birthdays: [null] },
    { birthdays: [{ ...DANA, day: 32 }] },
    { birthdays: [{ ...DANA, month: 1.5 }] },
    { birthdays: [{ ...DANA, name: "" }] },
    { birthdays: [DANA, { ...DANA, groupId: undefined }] },
  ])("refuses a malformed save %#", async (extra) => {
    expect((await save(extra)).status).toBe(400);
    expect(await savedPhones()).toEqual([]);
  });

  it("answers 500 without details when Redis fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    kvMock.hset.mockRejectedValue(new Error("upstash secret"));
    expect(await save()).toEqual({ status: 500, body: { error: "Internal server error" } });
    error.mockRestore();
  });
});
