import { collectionKeys, kv, newToken, parseUpsert, TOKEN_RE, type SharedCitation } from "./kv";

// Temporary, on a preview deployment only: copies the old groups' backed-up citations into their
// collections. Answers counts, never names, texts or tokens. `?run=copy` writes, anything else counts.
export const config = { runtime: "edge" };

const EXPIRES_AT = Date.parse("2026-12-25T18:00:00Z");

interface BackedUp {
  id?: unknown;
  text?: unknown;
  author?: unknown;
  createdByUsername?: unknown;
}

const norm = (name: unknown) => (typeof name === "string" ? name.trim().toLowerCase() : "");

async function getAll<T>(keys: string[]): Promise<(T | null)[]> {
  if (keys.length === 0) return [];
  const pipe = kv.pipeline();
  for (const key of keys) pipe.get(key);
  return (await pipe.exec()) as (T | null)[];
}

// Why the copy finds what it finds: membership by each person's own key, not the group's list, and
// under whose name the collection holds what a waiting member's backup has.
async function explain(groupKeys: string[], backupKeys: string[]) {
  const memberKeys = await kv.keys("*:share:groupId");
  const memberOf = await getAll<string>(memberKeys);
  const userOf = (key: string) => key.slice(0, key.indexOf(":"));
  const backupUsers = [...new Set(backupKeys.map(userOf))];
  const inGroup = new Set(memberKeys.map(userOf));
  const lists = await getAll<string[]>(groupKeys);
  const listedAnywhere = new Set(lists.flatMap((l) => (l ?? []).map(norm)));
  const byGroup = [...new Set(memberOf)].map((groupId) => ({
    peopleByOwnKey: memberOf.filter((g) => g === groupId).length,
    peopleOnList: lists[groupKeys.indexOf(`group:${groupId}:members`)]?.length ?? null,
    groupId,
  }));
  const held = [];
  for (const { groupId } of byGroup) {
    const token = await kv.get<string>(`group:${groupId}:collection`);
    if (token === null) continue;
    const keys = await collectionKeys(token);
    const members = Object.keys((await kv.hgetall(keys.members)) ?? {});
    const citations = Object.values(
      (await kv.hgetall<Record<string, SharedCitation>>(keys.citations)) ?? {},
    );
    const people = memberKeys.map(userOf).filter((_, i) => memberOf[i] === groupId);
    for (const person of people) {
      const own = await getAll<BackedUp>(
        backupKeys.filter((k) => k.startsWith(`${person}:citations:`)),
      );
      const heldAs = new Map(citations.map((c) => [c.id as unknown, c.createdByUsername]));
      held.push({
        phoneMoved: members.includes(person),
        backedUp: own.length,
        backedUpNoCreator: own.filter((c) => c && !norm(c.createdByUsername)).length,
        backedUpAsOwn: own.filter((c) => norm(c?.createdByUsername) === person).length,
        inCollection: own.filter((c) => heldAs.has(c?.id)).length,
        inCollectionUnderTheirName: citations.filter((c) => c.createdByUsername === person).length,
      });
    }
  }
  return {
    peopleWithBackedUpCitations: backupUsers.length,
    citationsPerPersonOutsideGroups: backupUsers
      .filter((u) => !inGroup.has(u))
      .map((u) => ({
        citations: backupKeys.filter((k) => userOf(k) === u).length,
        onAnOldGroupList: listedAnywhere.has(u),
      })),
    groupsPeopleAreIn: byGroup.map(({ groupId: _groupId, ...counts }) => counts),
    held,
  };
}

async function copyGroup(groupId: string, backupKeys: string[], write: boolean) {
  const claimKey = `group:${groupId}:collection`;
  const listed = [
    ...new Set(((await kv.get<string[]>(`group:${groupId}:members`)) ?? []).map(norm)),
  ].filter(Boolean);
  const groupIds = await getAll<string>(listed.map((m) => `${m}:share:groupId`));
  const members = listed.filter((_, i) => groupIds[i] === groupId);

  let token = await kv.get<string>(claimKey);
  if (token !== null && !TOKEN_RE.test(String(token))) throw new Error("bad claim");
  const joined = new Set<string>();
  const held = new Set<string>();
  if (token !== null) {
    const keys = await collectionKeys(token);
    for (const m of Object.keys((await kv.hgetall(keys.members)) ?? {})) joined.add(m);
    for (const id of Object.keys((await kv.hgetall(keys.citations)) ?? {})) held.add(id);
  }
  const heldBefore = held.size;

  const backups = new Map<string, BackedUp[]>();
  for (const m of members) {
    const keys = backupKeys.filter((k) => k.startsWith(`${m}:citations:`));
    backups.set(
      m,
      (await getAll<BackedUp>(keys)).filter((c): c is BackedUp => c !== null),
    );
  }
  const creators = new Map<unknown, string>();
  for (const c of [...backups.values()].flat()) {
    if (norm(c.createdByUsername)) creators.set(c.id, norm(c.createdByUsername));
  }

  const waiting = members.filter((m) => !joined.has(m));
  const logs = await getAll<string[]>(waiting.map((m) => `${m}:share:deleteLog`));
  const skipped = { alreadyThere: 0, deletedByCreator: 0, refused: 0 };
  const othersOnly = new Set<unknown>();
  const toCopy: Record<string, SharedCitation> = {};
  let noOwn = 0;
  waiting.forEach((m, i) => {
    let own = 0;
    for (const c of backups.get(m)!) {
      const creator = norm(c.createdByUsername) || creators.get(c.id) || m;
      if (creator !== m) {
        othersOnly.add(c.id);
        continue;
      }
      own++;
      const parsed = parseUpsert(c);
      if (!parsed) skipped.refused++;
      else if (logs[i]?.includes(parsed.id)) skipped.deletedByCreator++;
      else if (held.has(parsed.id)) skipped.alreadyThere++;
      else {
        toCopy[parsed.id] = { ...parsed, createdByUsername: m };
        held.add(parsed.id);
      }
    }
    if (own === 0) noOwn++;
  });
  for (const id of held) othersOnly.delete(id);

  const entries = Object.values(toCopy);
  let copied = 0;
  if (write && entries.length > 0) {
    if (token === null) {
      const fresh = newToken();
      const claimed = await kv.set(claimKey, fresh, { nx: true });
      token = claimed === null ? await kv.get<string>(claimKey) : fresh;
      if (!TOKEN_RE.test(String(token))) throw new Error("bad claim");
    }
    const keys = await collectionKeys(token!);
    const pipe = kv.pipeline();
    pipe.set(keys.meta, { createdAt: Date.now(), fromGroupId: groupId }, { nx: true });
    for (const c of entries) pipe.hsetnx(keys.citations, c.id, c);
    const [, ...added] = (await pipe.exec()) as unknown[];
    copied = added.filter((n) => n === 1).length;
  }
  return {
    membersListed: listed.length,
    noLongerInGroup: listed.length - members.length,
    phoneAlreadyMoved: members.length - waiting.length,
    waiting: waiting.length,
    waitingWithEmptyBackup: waiting.filter((m) => backups.get(m)!.length === 0).length,
    waitingWithNoOwnCitations: noOwn,
    collectionHadBefore: heldBefore,
    toCopy: entries.length,
    toCopyByMember: waiting.map((m) => entries.filter((c) => c.createdByUsername === m).length),
    copied,
    skipped,
    seenOnlyInOthersBackups: othersOnly.size,
  };
}

export default async function handler(req: Request): Promise<Response> {
  const answer = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  if (process.env.VERCEL_ENV === "production" || Date.now() > EXPIRES_AT) {
    return answer({ error: "Gone" }, 410);
  }
  const write = new URL(req.url).searchParams.get("run") === "copy";
  try {
    const groupKeys = await kv.keys("group:*:members");
    const backupKeys = await kv.keys("*:citations:*");
    const groups = [];
    for (const key of groupKeys) {
      groups.push(
        await copyGroup(key.slice("group:".length, -":members".length), backupKeys, write),
      );
    }
    return answer({
      mode: write ? "copy" : "count",
      groupCount: groups.length,
      groups,
      why: await explain(groupKeys, backupKeys),
    });
  } catch (e) {
    console.error("[copy-old-groups] error:", e instanceof Error ? e.message : "unknown");
    return answer({ error: "Internal server error" }, 500);
  }
}
