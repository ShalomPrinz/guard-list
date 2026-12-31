import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@upstash/redis", async () => await import("../e2e/server/fake-redis"));

import { Redis, resetFakeRedis } from "../e2e/server/fake-redis";
import { birthdaysOn, israelDay, pushMessage, type PushBirthday } from "./_birthdayPush";
import { POST } from "./birthday-push";

const redis = new Redis();
const { subtle } = webcrypto;
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

const bytes = (text: string) => new Uint8Array(Buffer.from(text, "base64url"));
const text = (data: ArrayBuffer | Uint8Array<ArrayBuffer>) =>
  Buffer.from(data as ArrayBuffer).toString("base64url");
const utf8 = (value: string) => new Uint8Array(new TextEncoder().encode(value));
const concat = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number) {
  const key = await subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  const params = { name: "HKDF", hash: "SHA-256", salt, info };
  return new Uint8Array(await subtle.deriveBits(params, key, length * 8));
}

/** A phone's side of RFC 8291, written apart from the library that encrypts. */
async function decrypt(
  body: Uint8Array,
  phone: { publicKey: Uint8Array; privateKey: webcrypto.CryptoKey; auth: Uint8Array },
): Promise<string> {
  const salt = body.slice(0, 16);
  const senderKey = body.slice(21, 21 + body[20]);
  const curve = { name: "ECDH", namedCurve: "P-256" };
  const sender = await subtle.importKey("raw", senderKey, curve, false, []);
  const shared = new Uint8Array(
    await subtle.deriveBits({ name: "ECDH", public: sender }, phone.privateKey, 256),
  );
  const info = concat(utf8("WebPush: info\0"), phone.publicKey, senderKey);
  const secret = await hkdf(phone.auth, shared, info, 32);
  const key = await hkdf(salt, secret, utf8("Content-Encoding: aes128gcm\0"), 16);
  const iv = await hkdf(salt, secret, utf8("Content-Encoding: nonce\0"), 12);
  const aes = await subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(
    await subtle.decrypt({ name: "AES-GCM", iv }, aes, body.slice(21 + body[20])),
  );
  // One record, so its text ends with the delimiter of the last one
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

async function newPhone(name: string, birthdays: PushBirthday[]) {
  const curve = { name: "ECDH", namedCurve: "P-256" };
  const pair = await subtle.generateKey(curve, true, ["deriveBits"]);
  const publicKey = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  const auth = webcrypto.getRandomValues(new Uint8Array(16));
  const endpoint = `https://fcm.googleapis.com/fcm/send/${name}`;
  const subscription = { endpoint, keys: { p256dh: text(publicKey), auth: text(auth) } };
  await redis.hset("birthdayPush:phones", { [name]: { subscription, birthdays } });
  return { endpoint, publicKey, privateKey: pair.privateKey, auth };
}

async function newKeyPair() {
  const curve = { name: "ECDSA", namedCurve: "P-256" };
  const pair = await subtle.generateKey(curve, true, ["sign", "verify"]);
  const publicKey = text(await subtle.exportKey("raw", pair.publicKey));
  const { d } = await subtle.exportKey("jwk", pair.privateKey);
  await redis.set("birthdayPush:keyPair", { publicKey, privateKey: d });
  return { publicKey, verifyKey: pair.publicKey };
}

const person = (name: string, day: number, month: number, groupId = "g1"): PushBirthday => ({
  groupId,
  memberId: `m-${name}`,
  name,
  day,
  month,
});
const DANA = person("דנה", 10, 3);
const sentTo = () => fetchMock.mock.calls.map(([url]) => url.split("/").pop());
const phonesLeft = async () =>
  Object.keys((await redis.hgetall<Record<string, unknown>>("birthdayPush:phones")) ?? {});

// 10 March 2027, 08:05 in Israel
const MORNING = new Date("2027-03-10T06:05:00Z");

describe("the daily run", () => {
  beforeEach(async () => {
    // Only the date: the real timers are needed by fetch's timeout and the crypto calls
    vi.useFakeTimers({ toFake: ["Date"], now: MORNING });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    fetchMock.mockReset().mockImplementation(async () => new Response(null, { status: 201 }));
    resetFakeRedis();
    await newKeyPair();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sends a phone the message it can decrypt, good until the day ends", async () => {
    const phone = await newPhone("a", [DANA, person("יוסי", 11, 3)]);

    expect((await POST()).status).toBe(204);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(phone.endpoint);
    expect(JSON.parse(await decrypt(init.body as Uint8Array, phone))).toEqual({
      title: "היום יום ההולדת של דנה",
      body: "ברכה מוכנה מחכה לשליחה",
      url: `/group/g1/message/${encodeURIComponent("m-דנה")}`,
    });
    const headers = new Headers(init.headers);
    expect(headers.get("content-encoding")).toBe("aes128gcm");
    expect(headers.get("ttl")).toBe(String((15 * 60 + 55) * 60));
  });

  it("signs for that push service with the server's key", async () => {
    const { publicKey, verifyKey } = await newKeyPair();
    await newPhone("a", [DANA]);

    await POST();

    const header = new Headers(fetchMock.mock.calls[0][1].headers).get("authorization")!;
    const [, token, sentKey] = header.match(/^vapid t=([^,]+), ?k=(.+)$/)!;
    const [head, claims, signature] = token.split(".");
    const signed = utf8(`${head}.${claims}`);
    const algorithm = { name: "ECDSA", hash: "SHA-256" };
    expect(sentKey).toBe(publicKey);
    expect(await subtle.verify(algorithm, verifyKey, bytes(signature), signed)).toBe(true);
    const { aud, sub, exp } = JSON.parse(Buffer.from(claims, "base64url").toString());
    expect({ aud, sub }).toEqual({
      aud: "https://fcm.googleapis.com",
      sub: "https://guard-list-vercel.vercel.app",
    });
    expect(exp * 1000 - Date.now()).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
  });

  it("notifies a phone once a day, however often and at once it runs", async () => {
    await newPhone("a", [DANA]);
    await Promise.all([POST(), POST()]);
    await POST();
    expect(sentTo()).toEqual(["a"]);
  });

  it("notifies again the next year", async () => {
    await newPhone("a", [DANA]);
    await POST();
    vi.setSystemTime(new Date("2028-03-10T06:05:00Z"));
    await POST();
    expect(sentTo()).toEqual(["a", "a"]);
  });

  it("asks Redis for one thing on a day with no birthday", async () => {
    await newPhone("a", [person("יוסי", 11, 3)]);
    const get = vi.spyOn(Redis.prototype, "get");
    const pipeline = vi.spyOn(Redis.prototype, "pipeline");
    expect((await POST()).status).toBe(204);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(pipeline).not.toHaveBeenCalled();
  });

  it.each([404, 410])("forgets a phone whose subscription ended (%i)", async (status) => {
    await newPhone("dead", [DANA]);
    await newPhone("alive", [DANA]);
    fetchMock.mockImplementation(
      async (url) => new Response(null, { status: url.endsWith("dead") ? status : 201 }),
    );
    await POST();
    expect(await phonesLeft()).toEqual(["alive"]);
  });

  it("tries a refused phone again in the day's second run, and only that one", async () => {
    await newPhone("a", [DANA]);
    await newPhone("b", [DANA]);
    fetchMock.mockImplementationOnce(async () => new Response("busy", { status: 503 }));
    await POST();
    expect(await phonesLeft()).toEqual(["a", "b"]);

    await POST();
    expect(sentTo()).toEqual(["a", "b", "a"]);
  });

  it("never repeats one that got no answer, as it may have arrived", async () => {
    await newPhone("a", [DANA]);
    await newPhone("b", [DANA]);
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect((await POST()).status).toBe(204);
    await POST();
    expect(sentTo()).toEqual(["a", "b"]);
  });

  it("answers 500 when Redis fails", async () => {
    vi.spyOn(Redis.prototype, "hgetall").mockRejectedValue(new Error("down"));
    expect((await POST()).status).toBe(500);
  });
});

describe("the day in Israel", () => {
  it.each([
    ["winter", "2027-01-05T21:59:59Z", "2027-01-05", 1],
    ["winter, past midnight", "2027-01-05T22:00:00Z", "2027-01-06", 86_400],
    ["summer", "2027-07-05T20:59:59Z", "2027-07-05", 1],
    ["summer, past midnight", "2027-07-05T21:00:00Z", "2027-07-06", 86_400],
  ])("follows the clock there in %s", (_, now, date, secondsLeft) => {
    expect(israelDay(new Date(now))).toEqual({ date, secondsLeft });
  });
});

describe("whose birthday it is", () => {
  const leap = person("נולד ב-29", 29, 2);
  const names = (date: string) => birthdaysOn([leap, DANA], date).map((b) => b.name);

  it("keeps 29 February on the 28th in a common year, as the app does", () => {
    expect(names("2027-02-28")).toEqual([leap.name]);
    expect(names("2027-03-01")).toEqual([]);
    expect(names("2028-02-28")).toEqual([]);
    expect(names("2028-02-29")).toEqual([leap.name]);
  });

  it("takes the same day of another month for no one", () => {
    expect(names("2027-03-10")).toEqual(["דנה"]);
    expect(names("2027-04-10")).toEqual([]);
  });
});

describe("what the notification says", () => {
  it("names several people and opens home", () => {
    expect(pushMessage([DANA, person("יוסי", 10, 3, "g2")])).toEqual({
      title: "2 ימי הולדת היום",
      body: "דנה, יוסי",
      url: "/",
    });
  });

  it("counts someone in two of the phone's groups once", () => {
    const { title, url } = pushMessage([DANA, { ...DANA, groupId: "g2" }]);
    expect(title).toBe("היום יום ההולדת של דנה");
    expect(url).toMatch(/^\/group\/g[12]\/message\//);
  });

  it("cuts a long list, so the notification stays small enough to send", () => {
    const many = Array.from({ length: 13 }, (_, i) => person(`לוחם ${i + 1}`, 10, 3));
    const { title, body } = pushMessage(many);
    expect(title).toBe("13 ימי הולדת היום");
    expect(body).toMatch(/לוחם 10 ועוד 3$/);
  });
});
