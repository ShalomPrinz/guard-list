import { Redis } from "@upstash/redis";
import { generateRequestDetails } from "web-push";
import {
  birthdaysOn,
  israelDay,
  KEY_PAIR_KEY,
  PHONES_KEY,
  pushMessage,
  sentKey,
  type PushKeyPair,
  type PushMessage,
  type PushPhone,
} from "./_birthdayPush.js";

// Runs on Node, as web-push needs. Only Vercel's scheduler can call it: its trigger in vercel.json
// leaves it without a URL.
const kv = new Redis({
  url: process.env.UPSTASH_KV_GUARD_APP_KV_REST_API_URL!,
  token: process.env.UPSTASH_KV_GUARD_APP_KV_REST_API_TOKEN!,
});

// Whom a push service may turn to about this sender; Apple refuses one that isn't a real address.
const SENDER = "https://guard-list-vercel.vercel.app";
const SEND_TIMEOUT_MS = 10_000;
const SENT_MARK_SECONDS = 2 * 24 * 60 * 60;

type Outcome = "sent" | "gone" | "refused" | "unknown";

async function send(
  { subscription }: PushPhone,
  message: PushMessage,
  keyPair: PushKeyPair,
  secondsToLive: number,
): Promise<Outcome> {
  try {
    const request = generateRequestDetails(subscription, JSON.stringify(message), {
      vapidDetails: { subject: SENDER, ...keyPair },
      TTL: secondsToLive,
      urgency: "high", // a phone lying still is woken for it
    });
    const { "Content-Length": _length, ...headers } = request.headers;
    const response = await fetch(request.endpoint, {
      method: "POST",
      headers: headers as Record<string, string>,
      body: new Uint8Array(request.body!),
      redirect: "manual",
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (response.ok) return "sent";
    if (response.status === 404 || response.status === 410) return "gone";
    console.error("[birthday-push] refused:", response.status, await response.text());
    return "refused";
  } catch (e) {
    // It may have arrived, so it is never sent again
    console.error("[birthday-push] no answer:", e);
    return "unknown";
  }
}

/** One notification to every phone that holds a birthday of today and wasn't notified yet. */
async function notifyPhones(): Promise<void> {
  const { date, secondsLeft } = israelDay(new Date());
  const phones = Object.entries((await kv.hgetall<Record<string, PushPhone>>(PHONES_KEY)) ?? {});
  const due = phones.flatMap(([id, phone]) => {
    const today = birthdaysOn(phone.birthdays, date);
    return today.length > 0 ? [{ id, phone, message: pushMessage(today) }] : [];
  });
  if (due.length === 0) return console.log(`[birthday-push] ${date}: none of ${phones.length}`);

  const keyPair = await kv.get<PushKeyPair>(KEY_PAIR_KEY);
  if (keyPair === null) throw new Error("no key pair");

  // Marked before it is sent, so two runs at once can't both send it
  const mark = kv.pipeline();
  for (const { id } of due) mark.hsetnx(sentKey(date), id, 1);
  mark.expire(sentKey(date), SENT_MARK_SECONDS);
  const marked = await mark.exec();
  const mine = due.filter((_, i) => marked[i] === 1);

  const outcomes = await Promise.all(
    mine.map(({ phone, message }) => send(phone, message, keyPair, secondsLeft)),
  );
  const idsOf = (outcome: Outcome) =>
    mine.filter((_, i) => outcomes[i] === outcome).map(({ id }) => id);
  const gone = idsOf("gone");
  const refused = idsOf("refused");
  if (gone.length > 0) await kv.hdel(PHONES_KEY, ...gone);
  // For the day's second run to try again
  if (refused.length > 0) await kv.hdel(sentKey(date), ...refused);
  console.log(
    `[birthday-push] ${date}: ${idsOf("sent").length} sent, ${gone.length} gone, ` +
      `${refused.length} refused, ${idsOf("unknown").length} unknown, ` +
      `${due.length - mine.length} already sent, ${phones.length} phones`,
  );
}

export async function POST(): Promise<Response> {
  try {
    await notifyPhones();
    return new Response(null, { status: 204 });
  } catch (e) {
    console.error("[birthday-push] error:", e);
    return new Response(null, { status: 500 });
  }
}
