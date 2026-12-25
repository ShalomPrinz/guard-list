import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@upstash/redis", async () => import("../e2e/server/fake-redis"));
vi.mock("@upstash/ratelimit", () => {
  const Ratelimit = vi.fn().mockImplementation(() => ({
    limit: async () => ({ success: true }),
  })) as unknown as { slidingWindow: unknown };
  Ratelimit.slidingWindow = vi.fn();
  return { Ratelimit };
});

import { Redis, resetFakeRedis } from "../e2e/server/fake-redis";
import kvHandler from "./kv";
import handler from "./copy-old-groups";

const db = new Redis();
const run = async (mode = "") => {
  const res = await handler(new Request(`http://localhost/api/copy-old-groups${mode}`));
  return { status: res.status, text: await res.clone().text(), body: await res.json() };
};
const call = async (body: unknown) => {
  const res = await kvHandler(
    new Request("http://localhost/api/kv", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return res.json();
};
const backup = (user: string, id: string, by?: string, extra = {}) =>
  db.set(`${user}:citations:${id}`, {
    id,
    text: `text ${id}`,
    author: "א. כהן",
    usedInListIds: ["s1"],
    ...(by ? { createdByUsername: by } : {}),
    ...extra,
  });
const group = async (id: string, ...members: string[]) => {
  await db.set(`group:${id}:members`, members);
  for (const m of members) await db.set(`${m}:share:groupId`, id);
};
const open = async (username: string, groupId = "g1") => {
  const { token } = await call({ action: "collectionMigrate", username, groupId });
  return call({ action: "collectionSync", username, token });
};
const ids = (r: { citations: { id: string }[] }) => r.citations.map((c) => c.id).sort();

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z"), toFake: ["Date"] });
  vi.unstubAllEnvs();
  resetFakeRedis();
});

it("counts without writing, and never answers a name, a text or a token", async () => {
  await group("g1", "דנה לוי", "avi");
  await backup("דנה לוי", "d1", "דנה לוי");
  const { text, body } = await run();
  expect(body.groups[0]).toMatchObject({ waiting: 2, toCopy: 1, copied: 0 });
  expect(await db.get("group:g1:collection")).toBeNull();
  await run("?run=copy");
  const token = (await db.get("group:g1:collection")) as string;
  const again = await run();
  for (const secret of ["דנה", "avi", "text d1", token]) {
    expect(text).not.toContain(secret);
    expect(again.text).not.toContain(secret);
  }
});

it("copies each member's own citations, by the sync's fields, into the collection their phones open", async () => {
  await group("g1", "dana", "avi");
  await backup("dana", "d1", "Dana");
  await backup("avi", "a1", "avi");
  await backup("avi", "d1", "Dana", { text: "stale copy" });
  await backup("avi", "d2", "Dana");
  const { body } = await run("?run=copy");
  expect(body.groups[0]).toMatchObject({ copied: 2, seenOnlyInOthersBackups: 1 });
  const seen = await open("avi");
  expect(seen.members).toEqual(["avi"]);
  expect(seen.citations).toContainEqual({
    id: "d1",
    text: "text d1",
    author: "א. כהן",
    createdByUsername: "dana",
  });
  expect(ids(seen)).toEqual(["a1", "d1"]);
});

it("gives a citation with no creator to the creator another backup names, else to one holder", async () => {
  await group("g1", "dana", "avi");
  await backup("dana", "x");
  await backup("avi", "x", "avi");
  await backup("dana", "y");
  await backup("avi", "y");
  await run("?run=copy");
  const { citations } = await open("dana");
  const owner = (id: string) =>
    citations.find((c: { id: string }) => c.id === id).createdByUsername;
  expect([owner("x"), owner("y")]).toEqual(["avi", "dana"]);
  expect(citations).toHaveLength(2);
});

it("skips someone whose phone moved, someone who left, deleted ids and what the server refuses", async () => {
  await group("g1", "moved", "left", "dana");
  await backup("moved", "deletedOnPhone", "moved");
  await open("moved");
  await db.set("left:share:groupId", "g2");
  await backup("left", "l1", "left");
  await backup("dana", "gone", "dana");
  await db.set("dana:share:deleteLog", ["gone"]);
  await backup("dana", "long", "dana", { text: "א".repeat(2001) });
  await backup("dana", "ok", "dana");
  const { body } = await run("?run=copy");
  expect(body.groups[0]).toMatchObject({
    noLongerInGroup: 1,
    phoneAlreadyMoved: 1,
    waiting: 1,
    copied: 1,
    skipped: { alreadyThere: 0, deletedByCreator: 1, refused: 1 },
  });
  expect(ids(await open("dana"))).toEqual(["ok"]);
});

it("never overwrites, and a second run adds nothing", async () => {
  await group("g1", "dana", "avi");
  await backup("dana", "d1", "dana");
  await backup("avi", "a1", "avi");
  await run("?run=copy");
  const { token } = await call({ action: "collectionMigrate", username: "dana", groupId: "g1" });
  const edit = { id: "d1", text: "edited", author: "א" };
  await call({ action: "collectionSync", username: "dana", token, upserts: [edit] });
  const { body } = await run("?run=copy");
  expect(body.groups[0]).toMatchObject({ copied: 0, skipped: { alreadyThere: 1 } });
  const { citations } = await open("avi");
  expect(citations.find((c: { id: string }) => c.id === "d1").text).toBe("edited");
});

it("deletes and changes no old key", async () => {
  await group("g1", "dana");
  await backup("dana", "d1", "dana");
  const before = await db.keys("*");
  const values = await Promise.all(before.map((k) => db.get(k)));
  await run("?run=copy");
  expect(await Promise.all(before.map((k) => db.get(k)))).toEqual(values);
});

it("is gone in production and after its deadline", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await run("?run=copy")).status).toBe(410);
  vi.unstubAllEnvs();
  vi.setSystemTime(new Date("2026-12-25T18:00:01Z"));
  expect((await run()).status).toBe(410);
});
