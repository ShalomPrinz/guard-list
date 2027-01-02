import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import {
  isPushEndpoint,
  KEY_PAIR_KEY,
  PHONES_KEY,
  type PushBirthday,
  type PushKeyPair,
  type PushPhone,
  type PushSubscriptionData,
} from "./_birthdayPush.js";

export const config = { runtime: "edge" };

// Never the unprefixed KV_REST_API_* names: on Vercel they can belong to another, archived store.
const kv = new Redis({
  url: process.env.UPSTASH_KV_GUARD_APP_KV_REST_API_URL!,
  token: process.env.UPSTASH_KV_GUARD_APP_KV_REST_API_TOKEN!,
});

// SECURITY: The limit on taking a username, where trying many names must not pass by reaching several
// instances. Backed by Redis, it costs about 4 commands a call, so the other calls are counted in memory.
const CLAIM_ACTIONS = ["deviceClaim", "rawGet", "rawSet"];
const claimRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(60, "1 m"),
  prefix: "ratelimit",
});

// Dedicated rate limiter for guest citation submissions — tighter limit to prevent spam.
const guestRatelimit = new Ratelimit({
  redis: kv,
  limiter: Ratelimit.slidingWindow(20, "1 m"),
  prefix: "ratelimit:guest",
});

// SECURITY: Counts calls per IP and clock minute in this instance's memory, which costs no Redis command
// but is looser: each instance counts alone. Phones on one network share an IP.
function memoryLimiter(perMinute: number): (ip: string) => boolean {
  let window = { minute: 0, counts: new Map<string, number>() };
  return (ip) => {
    const minute = Math.floor(Date.now() / 60_000);
    if (window.minute !== minute) window = { minute, counts: new Map() };
    const count = (window.counts.get(ip) ?? 0) + 1;
    window.counts.set(ip, count);
    return count <= perMinute;
  };
}

const isCallAllowed = memoryLimiter(60);
// Shared groups have budgets of their own, so a burst of backup calls never holds up a friend's change.
const isGroupCallAllowed = memoryLimiter(60);
const isGroupAskAllowed = memoryLimiter(120); // a question for news, at every opening of the app

// SECURITY: First parts of the keys the server owns. A user with such a name would read, write and,
// by removing their backup, delete everyone's; a test finds any key here that has no name in the list.
const RESERVED_USERNAMES = [
  "birthdayPush",
  "col",
  "device",
  "deviceMove",
  "group",
  "ratelimit",
  "sharedGroup",
  "sharedGroupInvite",
].map((name) => name.toLowerCase());

// SECURITY: Username must not contain ':' (namespace separator) or Redis glob chars, of which a
// backslash is one: `co\l:*` matches every key of `col`.
// Allows any Unicode letter/number/space so existing Hebrew usernames remain valid.
function isValidUsername(username: string): boolean {
  if (!username || username.length < 2 || username.length > 64) return false;
  if (RESERVED_USERNAMES.includes(username.toLowerCase())) return false;
  // Disallow characters that could escape the KV namespace or inject glob patterns.
  return !/[:*?[\]^\\]/.test(username);
}

// SECURITY: Raw-action keys (device registration only) must start with the literal prefix
// "device:" followed by 1–128 characters that are not ':' (the namespace separator) or Redis
// glob chars. Unicode letters and spaces are allowed so Hebrew usernames can register.
// This structurally prevents any rawGet/rawSet key from overlapping with user-namespaced
// keys ({username}:{namespace}:{id}).
const RAW_KEY_RE = /^device:[^:*?[\]^]{1,128}$/;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function handleGuestSubmit(body: Record<string, unknown>, ip: string): Promise<Response> {
  const { success: guestOk } = await guestRatelimit.limit(ip);
  if (!guestOk) return json({ error: "Too many requests" }, 429);

  const targetUsername =
    typeof body.targetUsername === "string" ? body.targetUsername.trim().toLowerCase() : "";
  if (!isValidUsername(targetUsername)) return json({ error: "Invalid targetUsername" }, 400);

  const text = typeof body.text === "string" ? body.text : "";
  if (!text || text.length > 500) return json({ error: "Invalid text" }, 400);

  const author = typeof body.author === "string" ? body.author : "";
  if (!author || author.length > 120) return json({ error: "Invalid author" }, 400);

  const id = crypto.randomUUID();
  await kv.set(`${targetUsername}:guestCitations:${id}`, {
    id,
    text,
    author,
    submittedAt: Date.now(),
  });
  return json({ ok: true, id });
}

// SECURITY: rawGet/rawSet are a restricted escape hatch for device-registration keys only.
// Keys must match a safe ASCII pattern and cannot use username namespacing.
async function handleRawGet(body: Record<string, unknown>): Promise<Response> {
  const key = body.key as string;
  if (!key || !RAW_KEY_RE.test(key)) return json({ error: "Invalid key" }, 400);
  const value = await kv.get(key);
  return json({ value: value ?? null });
}

async function handleRawSet(body: Record<string, unknown>): Promise<Response> {
  const key = body.key as string;
  // SECURITY: rawGet/rawSet are a restricted escape hatch for device-registration keys only.
  // Keys must match a safe ASCII pattern and cannot use username namespacing.
  if (!key || !RAW_KEY_RE.test(key)) return json({ error: "Invalid key" }, 400);
  await kv.set(key, body.value);
  return json({ ok: true });
}

// A name belongs to one device. A name from before this action may move once to a new device; the
// move's key names the device that took it, so a claim cut off before the last write finishes on a
// retry. Its capital letter keeps it out of every user's (lowercased) namespace.
async function handleDeviceClaim(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const deviceId = body.deviceId;
  if (typeof deviceId !== "string" || !deviceId || deviceId.length > 128) {
    return json({ error: "Invalid deviceId" }, 400);
  }
  const deviceKey = `device:${username}`;
  const moveKey = `deviceMove:${username}`;

  if ((await kv.set(deviceKey, deviceId, { nx: true })) !== null) {
    // A name registered here has no move left.
    await kv.set(moveKey, deviceId);
    return json({ status: "registered" });
  }
  if ((await kv.get(deviceKey)) === deviceId) return json({ status: "connected" });

  if (body.move === true) await kv.set(moveKey, deviceId, { nx: true });
  const movedTo = await kv.get(moveKey);
  if (movedTo === null) return json({ status: "movable" });
  if (movedTo !== deviceId) return json({ status: "blocked" });
  await kv.set(deviceKey, deviceId);
  return json({ status: "connected" });
}

async function handleGet(
  body: Record<string, unknown>,
  ip: string,
  username: string,
  expectedPrefix: string,
): Promise<Response> {
  const key = body.key as string;
  // SECURITY: Reject any key that escapes the caller's declared username namespace.
  if (!key || !key.startsWith(expectedPrefix)) {
    console.warn("[kv] namespace violation", { ip, username, key });
    return json({ error: "Key namespace violation" }, 403);
  }
  const value = await kv.get(key);
  return json({ value: value ?? null });
}

async function handleSet(
  body: Record<string, unknown>,
  ip: string,
  username: string,
  expectedPrefix: string,
): Promise<Response> {
  const key = body.key as string;
  // SECURITY: Reject any key that escapes the caller's declared username namespace.
  if (!key || !key.startsWith(expectedPrefix)) {
    console.warn("[kv] namespace violation", { ip, username, key });
    return json({ error: "Key namespace violation" }, 403);
  }
  await kv.set(key, body.value);
  return json({ ok: true });
}

async function handleDel(
  body: Record<string, unknown>,
  ip: string,
  username: string,
  expectedPrefix: string,
): Promise<Response> {
  const key = body.key as string;
  // SECURITY: Reject any key that escapes the caller's declared username namespace.
  if (!key || !key.startsWith(expectedPrefix)) {
    console.warn("[kv] namespace violation", { ip, username, key });
    return json({ error: "Key namespace violation" }, 403);
  }
  await kv.del(key);
  return json({ ok: true });
}

const MAX_BATCH_KEYS = 500;

// Writes and deletes many of the caller's keys in one MSET and one DEL, which Upstash bills as a command
// each however many keys they take. Sending the same batch again is harmless, so a failed one is resent whole.
async function handleBatch(
  body: Record<string, unknown>,
  ip: string,
  username: string,
  expectedPrefix: string,
): Promise<Response> {
  const { set = {}, del = [] } = body;
  if (typeof set !== "object" || set === null || Array.isArray(set) || !Array.isArray(del)) {
    return json({ error: "set must be an object and del an array" }, 400);
  }
  const setKeys = Object.keys(set);
  const keys: unknown[] = [...setKeys, ...del];
  if (keys.length < 1 || keys.length > MAX_BATCH_KEYS) {
    return json({ error: `A batch takes 1–${MAX_BATCH_KEYS} keys` }, 400);
  }
  // SECURITY: Reject the whole batch if any key escapes the caller's declared username namespace.
  const foreign = keys.find((k) => typeof k !== "string" || !k.startsWith(expectedPrefix));
  if (foreign !== undefined) {
    console.warn("[kv] namespace violation in batch", { ip, username, key: foreign });
    return json({ error: "Key namespace violation" }, 403);
  }
  const write = kv.pipeline();
  if (setKeys.length > 0) write.mset(set as Record<string, unknown>);
  if (del.length > 0) write.del(...(del as string[]));
  await write.exec();
  return json({ ok: true });
}

async function handleList(
  body: Record<string, unknown>,
  ip: string,
  username: string,
  expectedPrefix: string,
): Promise<Response> {
  const prefix = body.prefix as string;
  // SECURITY: Reject any prefix that escapes the caller's declared username namespace.
  if (!prefix || !prefix.startsWith(expectedPrefix)) {
    console.warn("[kv] namespace violation", { ip, username, key: prefix });
    return json({ error: "Key namespace violation" }, 403);
  }
  // SECURITY: Reject suffix glob characters to prevent broader-than-intended key scans.
  const suffix = prefix.slice(expectedPrefix.length);
  if (suffix && !/^[a-zA-Z0-9_\-/:]+$/.test(suffix)) {
    return json({ error: "Invalid prefix" }, 400);
  }
  const allKeys = await kv.keys(`${prefix}*`);
  return json({ keys: allKeys });
}

async function handleMget(
  body: Record<string, unknown>,
  ip: string,
  username: string,
  expectedPrefix: string,
): Promise<Response> {
  const keys = body.keys;
  if (!Array.isArray(keys) || keys.length < 1 || keys.length > 100) {
    return json({ error: "keys must be an array of 1–100 elements" }, 400);
  }
  for (const k of keys) {
    if (typeof k !== "string" || !k || !k.startsWith(expectedPrefix)) {
      console.warn("[kv] namespace violation in mget", { ip, username, key: k });
      return json({ error: "Key namespace violation" }, 403);
    }
  }
  const pipeline = kv.pipeline();
  for (const k of keys) pipeline.get(k);
  const values = await pipeline.exec();
  return json({ values });
}

async function handleCrossSet(body: Record<string, unknown>, username: string): Promise<Response> {
  const targetUsername =
    typeof body.targetUsername === "string" ? body.targetUsername.trim().toLowerCase() : "";
  if (!isValidUsername(targetUsername)) {
    return json({ error: "Invalid targetUsername" }, 400);
  }
  if (username === targetUsername) {
    return json({ error: "Cannot cross-write to own namespace" }, 400);
  }
  const key = body.key as string;
  // SECURITY: Strict allowlist — only these sub-keys may be written cross-namespace.
  const ALLOWED_CROSS_KEYS = [
    "share:groupInvitation",
    "share:acceptNotification",
    "share:rejectionNotification",
  ] as const;
  if (!ALLOWED_CROSS_KEYS.includes(key as (typeof ALLOWED_CROSS_KEYS)[number])) {
    return json({ error: "Key not allowed for cross-write" }, 403);
  }
  // Enforce one-open-invitation-at-a-time rule for groupInvitation key.
  if (key === "share:groupInvitation") {
    // Check if target user exists (has a registered device key).
    // Use kv.get() for exact-key lookup — kv.keys() pattern matching over HTTP
    // mishandles usernames that contain spaces or non-ASCII characters.
    const deviceValue = await kv.get(`device:${targetUsername}`);
    if (deviceValue === null) {
      return json({ error: "User not found" }, 404);
    }
    // Check if target is already a member of a sharing group.
    const existingGroupId = await kv.get(`${targetUsername}:share:groupId`);
    if (existingGroupId !== null) {
      return json({ error: "Target already in a group" }, 422);
    }
    const existing = await kv.get(`${targetUsername}:share:groupInvitation`);
    if (existing !== null) {
      return json({ error: "Target already has a pending invitation" }, 409);
    }
  }
  await kv.set(`${targetUsername}:${key}`, body.value);
  return json({ ok: true });
}

async function handleCrossRead(body: Record<string, unknown>, username: string): Promise<Response> {
  const partnerUsername =
    typeof body.partnerUsername === "string" ? body.partnerUsername.trim().toLowerCase() : "";
  if (!isValidUsername(partnerUsername)) {
    return json({ error: "Invalid partnerUsername" }, 400);
  }
  // SECURITY: Group-based consent check — both users must be in the same sharing group.
  const callerGroupId = await kv.get(`${username}:share:groupId`);
  const targetGroupId = await kv.get(`${partnerUsername}:share:groupId`);
  if (!callerGroupId || !targetGroupId || callerGroupId !== targetGroupId) {
    return json({ error: "not in same group" }, 403);
  }
  try {
    const allKeys = await kv.keys(`${partnerUsername}:citations:*`);
    const citations = await Promise.all(allKeys.map((k) => kv.get(k)));
    const deleteLog = (await kv.get(`${partnerUsername}:share:deleteLog`)) as string[] | null;
    return json({ citations: citations.filter(Boolean), deleteLog: deleteLog ?? [] });
  } catch {
    return json({ error: "Internal server error" }, 500);
  }
}

async function handleGroupCreate(username: string): Promise<Response> {
  const existing = await kv.get(`${username}:share:groupId`);
  if (existing !== null) {
    return json({ error: "Already in a group" }, 400);
  }
  const groupId = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await kv.set(`group:${groupId}:members`, [username]);
  await kv.set(`${username}:share:groupId`, groupId);
  return json({ groupId });
}

async function handleGroupJoin(body: Record<string, unknown>, username: string): Promise<Response> {
  const groupId = typeof body.groupId === "string" ? body.groupId : "";
  if (!groupId) return json({ error: "Missing groupId" }, 400);
  const existing = await kv.get(`${username}:share:groupId`);
  if (existing !== null) {
    return json({ error: "Already in a group" }, 400);
  }
  const membersRaw = await kv.get(`group:${groupId}:members`);
  if (membersRaw === null) return json({ error: "Group not found" }, 404);
  const members: string[] = membersRaw as string[];
  members.push(username);
  await kv.set(`group:${groupId}:members`, members);
  await kv.set(`${username}:share:groupId`, groupId);
  return json({ ok: true });
}

async function handleGroupLeave(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const groupId = typeof body.groupId === "string" ? body.groupId : "";
  if (!groupId) return json({ error: "Missing groupId" }, 400);
  const storedGroupId = await kv.get(`${username}:share:groupId`);
  if (storedGroupId !== groupId) {
    return json({ error: "Not in this group" }, 403);
  }
  const membersRaw = await kv.get(`group:${groupId}:members`);
  if (membersRaw !== null) {
    const updated = (membersRaw as string[]).filter((m) => m !== username);
    await kv.set(`group:${groupId}:members`, updated);
  }
  await kv.del(`${username}:share:groupId`);
  return json({ ok: true });
}

async function handleCheckBackupSuspension(username: string): Promise<Response> {
  const val = await kv.get(`${username}:backupSuspendedUntil`);
  if (val === null || typeof val !== "number" || val <= Date.now()) {
    return json({ suspended: false });
  }
  return json({ suspended: true, suspendedUntil: val });
}

/** How long after removing the backup it can't be turned on again. */
const BACKUP_SUSPENSION_MS = 24 * 60 * 60 * 1000;

async function handleClearUserData(username: string): Promise<Response> {
  // Delete all user-namespaced keys in bulk
  const allKeys = await kv.keys(`${username}:*`);
  if (allKeys.length > 0) {
    await Promise.all(allKeys.map((k) => kv.del(k)));
  }
  // Write opt-out preference back so it survives a localStorage wipe
  await kv.set(`${username}:prefs:noBackup`, true);
  // Here and not in a call of its own, which could get lost after the deletion
  await kv.set(`${username}:backupSuspendedUntil`, Date.now() + BACKUP_SUSPENSION_MS);
  return json({ ok: true });
}

async function handleInvitationCancel(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const targetUsername =
    typeof body.targetUsername === "string" ? body.targetUsername.trim().toLowerCase() : "";
  if (!isValidUsername(targetUsername)) return json({ error: "Invalid targetUsername" }, 400);
  if (username === targetUsername) return json({ error: "Cannot cancel own invitation" }, 400);

  const existing = await kv.get(`${targetUsername}:share:groupInvitation`);
  if (existing === null) return json({ ok: true }); // already gone — idempotent

  const inv = existing as { fromUsername?: string };
  if (inv.fromUsername !== username) return json({ error: "Not authorized" }, 403);

  await kv.del(`${targetUsername}:share:groupInvitation`);
  return json({ ok: true });
}

async function handleInvitationDecline(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  // Invitee rejects their own pending invitation by deleting it.
  // Idempotent — if key is already gone, still returns ok: true.
  const existing = await kv.get(`${username}:share:groupInvitation`);
  if (existing === null) return json({ ok: true });

  await kv.del(`${username}:share:groupInvitation`);
  return json({ ok: true });
}

async function handleListGuestCitations(
  body: Record<string, unknown>,
  ip: string,
  username: string,
  expectedPrefix: string,
): Promise<Response> {
  const limit = typeof body.limit === "number" ? Math.max(1, Math.min(body.limit, 100)) : 5;
  const prefix = `${expectedPrefix}guestCitations:`;

  try {
    // Fetch all guest citation keys
    const allKeys = await kv.keys(`${prefix}*`);
    if (allKeys.length === 0) return json({ citations: [] });

    // Fetch all values via pipeline — a single HTTP request to Upstash.
    // We avoid kv.mget(...allKeys) spread because the SDK's mget signature requires a
    // non-empty tuple [string, ...string[]] and spreading a plain string[] from kv.keys()
    // is unreliable in Upstash SDK v1.x on Edge Runtime when the array is computed at runtime.
    const pipeline = kv.pipeline();
    for (const key of allKeys) {
      pipeline.get<{ id: string; text: string; author: string; submittedAt: number }>(key);
    }
    const values = (await pipeline.exec()) as ({
      id: string;
      text: string;
      author: string;
      submittedAt: number;
    } | null)[];

    // Filter out nulls and sort by submittedAt descending (newest first)
    const citations = values
      .filter(
        (v): v is { id: string; text: string; author: string; submittedAt: number } => v !== null,
      )
      .sort((a, b) => b.submittedAt - a.submittedAt)
      .slice(0, limit);

    return json({ citations });
  } catch (e) {
    // Root cause fix: log server-side errors so KV failures surface in Vercel logs
    // instead of being silently swallowed (causing kvListGuestCitationsLatest to return []).
    console.error("[kv] handleListGuestCitations error:", e);
    return json({ error: "Internal server error" }, 500);
  }
}

async function handleGroupGetMembers(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const groupId = typeof body.groupId === "string" ? body.groupId : "";
  if (!groupId) return json({ error: "Missing groupId" }, 400);
  const storedGroupId = await kv.get(`${username}:share:groupId`);
  if (storedGroupId !== groupId) {
    return json({ error: "Not in this group" }, 403);
  }
  const membersRaw = await kv.get(`group:${groupId}:members`);
  if (membersRaw === null) return json({ error: "Group not found" }, 404);
  return json({ members: membersRaw as string[] });
}

// ── Shared citation collections ─────────────────────────────────────────────────
// A collection is reached only by its link token: Redis keys hold the token's SHA-256, never the
// token, so neither a username nor a read of the keys opens one.

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const MAX_COLLECTION_WRITES = 500;

interface SharedCitation {
  id: string;
  text: string;
  author: string;
  createdByUsername: string;
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const newToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function collectionKeys(token: string) {
  const hash = await sha256(token);
  return {
    meta: `col:${hash}:meta`,
    members: `col:${hash}:members`,
    citations: `col:${hash}:citations`,
  };
}

function readToken(body: Record<string, unknown>): string | null {
  return typeof body.token === "string" && TOKEN_RE.test(body.token) ? body.token : null;
}

// Members come back in join order; citations as a list, since the hash field is the id.
function collectionReply(
  citations: Record<string, SharedCitation> | null,
  members: Record<string, number> | null,
) {
  return {
    citations: Object.values(citations ?? {}),
    members: Object.entries(members ?? {})
      .sort((a, b) => Number(a[1]) - Number(b[1]))
      .map(([name]) => name),
  };
}

function parseUpsert(value: unknown): Omit<SharedCitation, "createdByUsername"> | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, text, author } = value as Record<string, unknown>;
  if (typeof id !== "string" || !id || id.length > 128) return null;
  if (typeof text !== "string" || !text || text.length > 2000) return null;
  if (typeof author !== "string" || author.length > 120) return null;
  return { id, text, author };
}

async function handleCollectionCreate(username: string): Promise<Response> {
  const token = newToken();
  const keys = await collectionKeys(token);
  const now = Date.now();
  const pipe = kv.pipeline();
  pipe.set(keys.meta, { createdAt: now });
  pipe.hset(keys.members, { [username]: now });
  await pipe.exec();
  return json({ token });
}

// The old group's collection token is claimed with SET NX, so members moving over at the same time
// all land in the collection whoever wins created.
async function handleCollectionMigrate(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const groupId = typeof body.groupId === "string" ? body.groupId : "";
  if (!groupId) return json({ error: "Missing groupId" }, 400);
  const storedGroupId = await kv.get(`${username}:share:groupId`);
  if (storedGroupId !== groupId) return json({ error: "Not in this group" }, 403);

  const claimKey = `group:${groupId}:collection`;
  let token = newToken();
  const claimed = await kv.set(claimKey, token, { nx: true });
  if (claimed === null) {
    const existing = await kv.get(claimKey);
    if (typeof existing !== "string" || !TOKEN_RE.test(existing)) {
      console.error("[kv] collectionMigrate: bad claim for group", groupId);
      return json({ error: "Internal server error" }, 500);
    }
    token = existing;
  }
  const keys = await collectionKeys(token);
  const now = Date.now();
  const pipe = kv.pipeline();
  pipe.set(keys.meta, { createdAt: now, fromGroupId: groupId }, { nx: true });
  pipe.hsetnx(keys.members, username, now);
  await pipe.exec();
  return json({ token });
}

async function handleCollectionJoin(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const token = readToken(body);
  if (!token) return json({ error: "Invalid token" }, 400);
  const keys = await collectionKeys(token);
  if ((await kv.get(keys.meta)) === null) return json({ error: "Collection not found" }, 404);
  const pipe = kv.pipeline();
  pipe.hsetnx(keys.members, username, Date.now());
  pipe.hgetall(keys.citations);
  pipe.hgetall(keys.members);
  const [, citations, members] = (await pipe.exec()) as [
    unknown,
    Record<string, SharedCitation> | null,
    Record<string, number> | null,
  ];
  return json(collectionReply(citations, members));
}

async function handleCollectionLeave(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const token = readToken(body);
  if (!token) return json({ error: "Invalid token" }, 400);
  const keys = await collectionKeys(token);
  await kv.hdel(keys.members, username);
  return json({ ok: true });
}

// One call per sync: applies the caller's own changes, then answers the whole collection. A change
// to a citation someone else created is skipped and named in `rejected`, so one bad item never
// blocks the rest of a phone's changes.
async function handleCollectionSync(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const token = readToken(body);
  if (!token) return json({ error: "Invalid token" }, 400);
  const upsertsRaw = body.upserts ?? [];
  const deletesRaw = body.deletes ?? [];
  if (!Array.isArray(upsertsRaw) || !Array.isArray(deletesRaw)) {
    return json({ error: "upserts and deletes must be arrays" }, 400);
  }
  if (upsertsRaw.length + deletesRaw.length > MAX_COLLECTION_WRITES) {
    return json({ error: "Too many changes" }, 400);
  }
  const upserts = upsertsRaw.map(parseUpsert);
  if (upserts.some((u) => u === null)) return json({ error: "Invalid citation" }, 400);
  if (!deletesRaw.every((d) => typeof d === "string" && d && d.length <= 128)) {
    return json({ error: "Invalid delete id" }, 400);
  }
  const deletes = deletesRaw as string[];

  const keys = await collectionKeys(token);
  const read = kv.pipeline();
  read.hexists(keys.members, username);
  read.hgetall(keys.citations);
  read.hgetall(keys.members);
  const [isMember, citationsRaw, members] = (await read.exec()) as [
    number,
    Record<string, SharedCitation> | null,
    Record<string, number> | null,
  ];
  if (!isMember) return json({ error: "Not a member" }, 403);

  const citations = { ...(citationsRaw ?? {}) };
  const ownedByOther = (id: string) => {
    const owner = citations[id]?.createdByUsername;
    return owner !== undefined && owner !== username;
  };
  const rejected: string[] = [];
  const toSet: Record<string, SharedCitation> = {};
  for (const u of upserts as Omit<SharedCitation, "createdByUsername">[]) {
    if (ownedByOther(u.id)) {
      rejected.push(u.id);
      continue;
    }
    toSet[u.id] = { ...u, createdByUsername: username };
  }
  const toDelete: string[] = [];
  for (const id of deletes) {
    if (ownedByOther(id)) rejected.push(id);
    else if (citations[id]) toDelete.push(id);
  }

  if (Object.keys(toSet).length > 0 || toDelete.length > 0) {
    const write = kv.pipeline();
    if (Object.keys(toSet).length > 0) write.hset(keys.citations, toSet);
    if (toDelete.length > 0) write.hdel(keys.citations, ...toDelete);
    await write.exec();
    Object.assign(citations, toSet);
    for (const id of toDelete) delete citations[id];
  }
  return json({ ...collectionReply(citations, members), rejected });
}

// ── Shared groups ───────────────────────────────────────────────────────────────
// One group that several phones edit, kept as separate items so changes to two of them never meet.
// A phone gets in by an invite and stays in by its own secret key; only hashes of both are stored.

const ITEM_KEY_RE = /^(group|[a-z]{1,16}:[\w.-]{1,128})$/; // "group", or a kind and an id
const MAX_GROUP_CHANGES = 200;
const PEOPLE_CHANGED = "+"; // in the log, someone joined or left; never an item's key

interface GroupChange {
  key: string;
  value?: object; // absent = deleted
  at: number;
}
interface StoredItem {
  at: number; // when it was edited, by the server's clock
  v: object;
}
interface GroupPerson {
  username: string;
  at: number;
}

// `head`: createdAt, group, rev (the log's length), the open invite and a field per phone. `items`: also a
// `-key` field per deleted one. The capital letter keeps them out of every (lowercased) user's namespace.
function sharedGroupKeys(shareId: string) {
  return {
    head: `sharedGroup:${shareId}:head`,
    items: `sharedGroup:${shareId}:items`,
    log: `sharedGroup:${shareId}:log`,
  };
}
type SharedGroupKeys = ReturnType<typeof sharedGroupKeys>;

const isToken = (value: unknown): value is string =>
  typeof value === "string" && TOKEN_RE.test(value);

const phoneField = async (key: string) => `phone:${await sha256(key)}`;

// Join order; a person with two phones is listed once.
function peopleOf(head: Record<string, unknown> | null): string[] {
  const people = Object.entries(head ?? {})
    .filter(([field]) => field.startsWith("phone:"))
    .map(([, person]) => person as GroupPerson)
    .sort((a, b) => a.at - b.at)
    .map((p) => p.username);
  return [...new Set(people)];
}

function replyItem(key: string, items: Record<string, unknown>) {
  if (items[`-${key}`]) return { key, deleted: true };
  const stored = items[key] as StoredItem | null | undefined;
  return stored ? { key, value: stored.v } : null;
}

// `rev` is read before the items, so what changes in between is only sent again, never missed.
async function readGroup(keys: SharedGroupKeys) {
  const read = kv.pipeline();
  read.hgetall(keys.head);
  read.hgetall(keys.items);
  const [head, itemsRaw] = (await read.exec()) as (Record<string, unknown> | null)[];
  const items = itemsRaw ?? {};
  const itemKeys = new Set(Object.keys(items).map((field) => field.replace(/^-/, "")));
  const reply = {
    rev: Number(head?.rev ?? 0),
    full: true,
    items: [...itemKeys].map((key) => replyItem(key, items)),
    people: peopleOf(head),
  };
  return { head, reply };
}

function parseGroupChange(value: unknown, now: number): GroupChange | null {
  if (typeof value !== "object" || value === null) return null;
  const { key, value: item, deleted, age = 0 } = value as Record<string, unknown>;
  if (typeof key !== "string" || !ITEM_KEY_RE.test(key)) return null;
  if (typeof age !== "number" || !Number.isFinite(age)) return null;
  const at = now - Math.max(0, Math.round(age));
  // The group's own item can't be deleted, as a deletion would take its name for good
  if (deleted === true) return key === "group" ? null : { key, at };
  if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
  return { key, value: item, at };
}

// The phone picks the id and its key and saves them first, so a retry after a lost answer finds its group.
async function handleSharedGroupCreate(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const { shareId, key, groupId } = body;
  if (!isToken(shareId) || !isToken(key)) return json({ error: "Invalid shareId or key" }, 400);
  if (typeof groupId !== "string" || !groupId || groupId.length > 128) {
    return json({ error: "Invalid groupId" }, 400);
  }
  const { head } = sharedGroupKeys(shareId);
  const phone = await phoneField(key);
  const existing = await kv.hmget<Record<string, unknown>>(head, "createdAt", phone);
  if (existing?.createdAt) {
    return existing[phone] ? json({ ok: true }) : json({ error: "Already exists" }, 409);
  }
  const now = Date.now();
  await kv.hset(head, {
    createdAt: now,
    group: { id: groupId },
    rev: 0,
    [phone]: { username, at: now },
  });
  return json({ ok: true });
}

// The newest invite is the only one an unknown person can still use.
async function handleSharedGroupInvite(body: Record<string, unknown>): Promise<Response> {
  const { shareId, key } = body;
  if (!isToken(shareId) || !isToken(key)) return json({ error: "Invalid shareId or key" }, 400);
  const { head } = sharedGroupKeys(shareId);
  if (!(await kv.hexists(head, await phoneField(key)))) return json({ error: "Not a member" }, 403);
  const invite = newToken();
  const hash = await sha256(invite);
  const write = kv.multi();
  write.set(`sharedGroupInvite:${hash}`, { shareId });
  write.hset(head, { invite: hash });
  await write.exec();
  return json({ invite });
}

// An invite belongs to the first username that uses it, and keeps working for that one: a second tap,
// a lost answer or a new phone all get in, while anyone else is refused.
async function handleSharedGroupJoin(
  body: Record<string, unknown>,
  username: string,
): Promise<Response> {
  const { invite, key } = body;
  if (!isToken(invite) || !isToken(key)) return json({ error: "Invalid invite or key" }, 400);
  const hash = await sha256(invite);
  const inviteKey = `sharedGroupInvite:${hash}`;
  const usedKey = `${inviteKey}:usedBy`;
  const lookup = kv.pipeline();
  lookup.get(inviteKey);
  lookup.get(usedKey);
  const [record, usedBy] = (await lookup.exec()) as [
    { shareId: string } | null,
    { username: string } | null,
  ];
  if (record === null) return json({ status: "notFound" });

  const { shareId } = record;
  const keys = sharedGroupKeys(shareId);
  const phone = await phoneField(key);
  const head = await kv.hmget<Record<string, unknown>>(keys.head, "group", "invite", phone);
  // The last one left and took the group along
  if (!head?.group) return json({ status: "notFound" });
  const groupId = (head.group as { id: string }).id;
  if (head[phone]) {
    return json({ status: "alreadyIn", shareId, groupId, ...(await readGroup(keys)).reply });
  }

  let owner = usedBy;
  if (owner === null) {
    if (head.invite !== hash) return json({ status: "cancelled" });
    const won = await kv.set(usedKey, { username }, { nx: true });
    owner = won === null ? await kv.get<{ username: string }>(usedKey) : { username };
  }
  if (owner?.username !== username) return json({ status: "used" });

  const write = kv.multi();
  write.hset(keys.head, { [phone]: { username, at: Date.now() } });
  write.rpush(keys.log, PEOPLE_CHANGED);
  write.hincrby(keys.head, "rev", 1);
  await write.exec();
  return json({ status: "joined", shareId, groupId, ...(await readGroup(keys)).reply });
}

async function handleSharedGroupLeave(body: Record<string, unknown>): Promise<Response> {
  const { shareId, key } = body;
  if (!isToken(shareId) || !isToken(key)) return json({ error: "Invalid shareId or key" }, 400);
  const keys = sharedGroupKeys(shareId);
  const phone = await phoneField(key);
  if (!(await kv.hexists(keys.head, phone))) return json({ ok: true });
  const write = kv.multi();
  write.hdel(keys.head, phone);
  write.rpush(keys.log, PEOPLE_CHANGED);
  write.hincrby(keys.head, "rev", 1);
  write.hgetall(keys.head);
  const head = (await write.exec())[3] as Record<string, unknown> | null;
  // No phone can open it any more, and it holds private details
  if (peopleOf(head).length === 0) await kv.del(keys.head, keys.items, keys.log);
  return json({ ok: true });
}

// Per item the later edit wins, by its age so phones' clocks don't matter. A deletion is final: its
// mark is only ever added, so no edit racing it or sent late brings the item back.
async function handleSharedGroupSync(body: Record<string, unknown>): Promise<Response> {
  const { shareId, key, since, changes: changesRaw = [] } = body;
  if (!isToken(shareId) || !isToken(key)) return json({ error: "Invalid shareId or key" }, 400);
  if (since !== undefined && (!Number.isSafeInteger(since) || (since as number) < 0)) {
    return json({ error: "Invalid since" }, 400);
  }
  if (!Array.isArray(changesRaw)) return json({ error: "changes must be an array" }, 400);
  if (changesRaw.length > MAX_GROUP_CHANGES) return json({ error: "Too many changes" }, 400);
  const now = Date.now();
  const parsed = changesRaw.map((c) => parseGroupChange(c, now));
  if (parsed.some((c) => c === null)) return json({ error: "Invalid change" }, 400);
  const changes = parsed as GroupChange[];
  if (new Set(changes.map((c) => c.key)).size < changes.length) {
    return json({ error: "Duplicate key" }, 400);
  }

  const keys = sharedGroupKeys(shareId);
  const phone = await phoneField(key);
  // Opening the app: membership is checked on the same read that brings the group, to save a command
  if (since === undefined && changes.length === 0) {
    const { head, reply } = await readGroup(keys);
    return head?.[phone] ? json(reply) : json({ error: "Not a member" }, 403);
  }
  const check = kv.pipeline();
  check.hmget(keys.head, "rev", phone);
  if (changes.length > 0) {
    check.hmget(keys.items, ...changes.flatMap((c) => [c.key, `-${c.key}`]));
  }
  const [head, currentRaw] = (await check.exec()) as (Record<string, unknown> | null | undefined)[];
  if (!head?.[phone]) return json({ error: "Not a member" }, 403);
  const rev = Number(head.rev);
  const current = currentRaw ?? {};

  const toSet: Record<string, unknown> = {};
  const toDelete: string[] = [];
  const kept: string[] = []; // refused changes; the phone takes the server's item instead
  for (const change of changes) {
    const stored = current[change.key] as StoredItem | null | undefined;
    const isGone = Boolean(current[`-${change.key}`]);
    if (isGone || (change.value && stored && stored.at > change.at)) {
      kept.push(change.key);
    } else if (change.value) {
      toSet[change.key] = { at: change.at, v: change.value } satisfies StoredItem;
    } else {
      toSet[`-${change.key}`] = change.at;
      toDelete.push(change.key);
    }
  }

  const from = since !== undefined && (since as number) <= rev ? (since as number) : null;
  let log: string[] = [];
  const applied = Object.keys(toSet).map((field) => field.replace(/^-/, ""));
  if (applied.length > 0) {
    const write = kv.multi();
    write.hset(keys.items, toSet);
    write.rpush(keys.log, ...applied);
    write.hincrby(keys.head, "rev", applied.length);
    write.lrange(keys.log, from ?? 0, from === null ? 0 : -1);
    if (toDelete.length > 0) write.hdel(keys.items, ...toDelete);
    log = ((await write.exec()) as unknown[])[3] as string[];
  } else if (from !== null && from < rev) {
    log = await kv.lrange(keys.log, from, -1);
  }
  if (from === null) return json((await readGroup(keys)).reply);
  // Nobody else changed anything since, so what was just written is the answer, with no need to read it
  if (applied.length > 0 && log.length === applied.length && kept.length === 0) {
    const items = applied.map((k) => replyItem(k, toSet));
    return json({ rev: from + log.length, full: false, items });
  }

  const changed = [...new Set([...log.filter((k) => k !== PEOPLE_CHANGED), ...kept])];
  const read = kv.pipeline();
  const hasNewPeople = log.includes(PEOPLE_CHANGED);
  if (changed.length > 0) read.hmget(keys.items, ...changed.flatMap((k) => [k, `-${k}`]));
  if (hasNewPeople) read.hgetall(keys.head);
  const answers =
    changed.length > 0 || hasNewPeople
      ? ((await read.exec()) as (Record<string, unknown> | null)[])
      : [];
  const items = changed.length > 0 ? (answers[0] ?? {}) : {};
  return json({
    rev: from + log.length,
    full: false,
    items: changed.map((k) => replyItem(k, items)).filter((item) => item !== null),
    ...(hasNewPeople && { people: peopleOf(answers[answers.length - 1]) }),
  });
}

async function handleSharedGroup(
  action: string,
  body: Record<string, unknown>,
  ip: string,
): Promise<Response> {
  const isAsk =
    action === "sharedGroupSync" &&
    (body.changes === undefined || (Array.isArray(body.changes) && body.changes.length === 0));
  const isAllowed = isAsk ? isGroupAskAllowed(ip) : isGroupCallAllowed(ip);
  if (!isAllowed) return json({ error: "Too many requests" }, 429);

  // The phone's key is what lets it in; a username is only the name the others see.
  if (action === "sharedGroupSync") return handleSharedGroupSync(body);
  if (action === "sharedGroupInvite") return handleSharedGroupInvite(body);
  if (action === "sharedGroupLeave") return handleSharedGroupLeave(body);

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!isValidUsername(username)) return json({ error: "Invalid username" }, 400);
  if (action === "sharedGroupCreate") return handleSharedGroupCreate(body, username);
  if (action === "sharedGroupJoin") return handleSharedGroupJoin(body, username);
  return json({ error: "Unknown action" }, 400);
}

// ── Birthday notifications ──────────────────────────────────────────────────────
// Each phone hands over its push subscription with the birthdays it holds, and birthday-push.ts sends
// from that alone. A phone is known by its subscription's endpoint, a secret address of its own.

const MAX_PUSH_BIRTHDAYS = 300;
const MAX_PUSH_NAME = 60;

// Made on the first ask and kept: a new pair would end every phone's subscription.
async function handleBirthdayPushKey(): Promise<Response> {
  let keyPair = await kv.get<PushKeyPair>(KEY_PAIR_KEY);
  if (keyPair === null) {
    const made = await newPushKeyPair();
    const won = await kv.set(KEY_PAIR_KEY, made, { nx: true });
    keyPair = won === null ? await kv.get<PushKeyPair>(KEY_PAIR_KEY) : made;
  }
  if (!keyPair) throw new Error("no push key pair");
  return json({ publicKey: keyPair.publicKey });
}

async function newPushKeyPair(): Promise<PushKeyPair> {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
  ]);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { publicKey: base64url(publicKey), privateKey: d! };
}

async function parsePushSubscription(value: unknown): Promise<PushSubscriptionData | null> {
  const { endpoint, keys } = (value ?? {}) as Record<string, unknown>;
  const { p256dh, auth } = (keys ?? {}) as Record<string, unknown>;
  if (!isPushEndpoint(endpoint)) return null;
  if (typeof p256dh !== "string" || !/^[\w-]{87}$/.test(p256dh)) return null;
  if (typeof auth !== "string" || !/^[\w-]{22}$/.test(auth)) return null;
  try {
    // Throws on a key that isn't a point of the curve, which nothing could be encrypted for
    const raw = Uint8Array.from(atob(p256dh.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    );
    await crypto.subtle.importKey("raw", raw, { name: "ECDH", namedCurve: "P-256" }, false, []);
  } catch {
    return null;
  }
  return { endpoint, keys: { p256dh, auth } };
}

function parsePushBirthday(value: unknown): PushBirthday | null {
  const { groupId, memberId, name, day, month } = (value ?? {}) as Record<string, unknown>;
  const isId = (id: unknown): id is string => typeof id === "string" && !!id && id.length <= 128;
  const isUpTo = (n: unknown, max: number): n is number =>
    Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max;
  if (!isId(groupId) || !isId(memberId) || typeof name !== "string" || !name) return null;
  if (!isUpTo(day, 31) || !isUpTo(month, 12)) return null;
  return { groupId, memberId, name: name.slice(0, MAX_PUSH_NAME), day, month };
}

async function handleBirthdayPushSave(body: Record<string, unknown>): Promise<Response> {
  const subscription = await parsePushSubscription(body.subscription);
  if (!subscription) return json({ error: "Invalid subscription" }, 400);
  const { birthdays: raw } = body;
  if (!Array.isArray(raw) || raw.length > MAX_PUSH_BIRTHDAYS) {
    return json({ error: `birthdays must be an array of up to ${MAX_PUSH_BIRTHDAYS}` }, 400);
  }
  const birthdays = raw.map(parsePushBirthday).filter((b) => b !== null);
  if (birthdays.length < raw.length) return json({ error: "Invalid birthday" }, 400);
  const phone: PushPhone = { subscription, birthdays };
  await kv.hset(PHONES_KEY, { [await sha256(subscription.endpoint)]: phone });
  return json({ ok: true });
}

async function handleBirthdayPushRemove(body: Record<string, unknown>): Promise<Response> {
  const { endpoint } = body;
  if (!isPushEndpoint(endpoint)) return json({ error: "Invalid endpoint" }, 400);
  await kv.hdel(PHONES_KEY, await sha256(endpoint));
  return json({ ok: true });
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  // SECURITY: Reject non-JSON content types to prevent parser confusion attacks.
  if (!req.headers.get("content-type")?.includes("application/json")) {
    return json({ error: "Unsupported Media Type" }, 415);
  }

  // SECURITY: Reject oversized bodies to prevent memory exhaustion on Edge Function.
  const contentLength = parseInt(req.headers.get("content-length") ?? "0", 10);
  if (contentLength > 65_536) return json({ error: "Payload too large" }, 413);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const { action } = body;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  // guestSubmit: bypass origin check — guests visit from any URL (share links).
  if (action === "guestSubmit") {
    return handleGuestSubmit(body, ip);
  }

  // SECURITY: Origin check — reject requests from origins other than known app domains.
  // Accepts ALLOWED_ORIGIN (custom domain), VERCEL_PROJECT_PRODUCTION_URL (stable alias),
  // and VERCEL_URL (deployment-specific URL). If none are set, no restriction is applied (local dev).
  const allowedOrigins = new Set<string>();
  if (process.env.ALLOWED_ORIGIN) allowedOrigins.add(process.env.ALLOWED_ORIGIN);
  if (process.env.VERCEL_URL) allowedOrigins.add(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL)
    allowedOrigins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  const origin = req.headers.get("Origin");
  if (allowedOrigins.size > 0 && (!origin || !allowedOrigins.has(origin))) {
    return json({ error: "Forbidden" }, 403);
  }

  if (typeof action === "string" && action.startsWith("sharedGroup")) {
    try {
      return await handleSharedGroup(action, body, ip);
    } catch (e) {
      console.error("[kv] shared group error:", e);
      return json({ error: "Internal server error" }, 500);
    }
  }

  // SECURITY: Rate limit by client IP to prevent DoS and Upstash quota exhaustion.
  const isAllowed = CLAIM_ACTIONS.includes(action as string)
    ? (await claimRatelimit.limit(ip)).success
    : isCallAllowed(ip);
  if (!isAllowed) return json({ error: "Too many requests" }, 429);

  try {
    if (action === "rawGet") return handleRawGet(body);
    if (action === "rawSet") return handleRawSet(body);
    if (action === "birthdayPushKey") return await handleBirthdayPushKey();
    if (action === "birthdayPushSave") return await handleBirthdayPushSave(body);
    if (action === "birthdayPushRemove") return await handleBirthdayPushRemove(body);

    // SECURITY: All other actions require a valid username. The server enforces that every
    // key/prefix starts with the declared username — the client-supplied key is never trusted
    // as authoritative on its own. Note: the username itself is still client-declared (no auth
    // token); this prevents key-injection attacks but not deliberate username impersonation.
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    if (!isValidUsername(username)) {
      return json({ error: "Invalid username" }, 400);
    }
    const expectedPrefix = `${username}:`;

    if (action === "deviceClaim") return await handleDeviceClaim(body, username);
    if (action === "get") return handleGet(body, ip, username, expectedPrefix);
    if (action === "set") return handleSet(body, ip, username, expectedPrefix);
    if (action === "del") return handleDel(body, ip, username, expectedPrefix);
    if (action === "batch") return await handleBatch(body, ip, username, expectedPrefix);
    if (action === "list") return handleList(body, ip, username, expectedPrefix);
    if (action === "mget") return handleMget(body, ip, username, expectedPrefix);
    if (action === "listGuestCitations")
      return handleListGuestCitations(body, ip, username, expectedPrefix);
    if (action === "crossSet") return handleCrossSet(body, username);
    if (action === "crossRead") return handleCrossRead(body, username);
    if (action === "groupCreate") return handleGroupCreate(username);
    if (action === "groupJoin") return handleGroupJoin(body, username);
    if (action === "groupLeave") return handleGroupLeave(body, username);
    if (action === "groupGetMembers") return handleGroupGetMembers(body, username);
    if (action === "invitationCancel") return handleInvitationCancel(body, username);
    if (action === "invitationDecline") return handleInvitationDecline(body, username);
    if (action === "checkBackupSuspension") return handleCheckBackupSuspension(username);
    if (action === "clearUserData") return handleClearUserData(username);
    if (action === "collectionCreate") return await handleCollectionCreate(username);
    if (action === "collectionMigrate") return await handleCollectionMigrate(body, username);
    if (action === "collectionJoin") return await handleCollectionJoin(body, username);
    if (action === "collectionLeave") return await handleCollectionLeave(body, username);
    if (action === "collectionSync") return await handleCollectionSync(body, username);

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("[kv] handler error:", e);
    // SECURITY: Return a generic message — never leak internal Upstash error details to the client.
    return json({ error: "Internal server error" }, 500);
  }
}
