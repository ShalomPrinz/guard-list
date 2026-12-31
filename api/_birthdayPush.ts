// What the phones' actions in kv.ts and the daily run in birthday-push.ts share. The underscore keeps
// Vercel from serving this file as a function of its own.

/** Hash: a phone's endpoint, hashed → PushPhone. */
export const PHONES_KEY = "birthdayPush:phones";
/** The server's own key pair, which every phone's subscription is tied to. */
export const KEY_PAIR_KEY = "birthdayPush:keyPair";
/** Hash of the phones already notified on a date. */
export const sentKey = (date: string) => `birthdayPush:sent:${date}`;

export interface PushKeyPair {
  publicKey: string;
  privateKey: string;
}

export interface PushSubscriptionData {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushBirthday {
  groupId: string;
  memberId: string;
  name: string;
  day: number;
  month: number;
}

export interface PushPhone {
  subscription: PushSubscriptionData;
  birthdays: PushBirthday[];
}

export interface PushMessage {
  title: string;
  body: string;
  url: string; // a path in the app
}

// SECURITY: The server posts to the address a phone gives it, so only the browsers' own push services
// are taken: Chrome, Edge, Samsung; Safari; Firefox; Edge on Windows.
const PUSH_HOST_RE =
  /^(fcm\.googleapis\.com|[\w-]+\.push\.apple\.com|[\w-]+\.push\.services\.mozilla\.com|([\w-]+\.)+notify\.windows\.com)$/;

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1024) return false;
  try {
    const { protocol, host, username, password } = new URL(value);
    // `host` holds a port too, so any but https's own is refused
    return protocol === "https:" && !username && !password && PUSH_HOST_RE.test(host);
  } catch {
    return false;
  }
}

/** Date ("YYYY-MM-DD") and seconds left of it in Israel, summer time included. */
export function israelDay(now: Date): { date: string; secondsLeft: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jerusalem",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  const passed = Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, secondsLeft: 86_400 - passed };
}

/** Whose birthday a date is; as in the app, 29 February is kept on the 28th in a common year. */
export function birthdaysOn(birthdays: PushBirthday[], date: string): PushBirthday[] {
  const [year, month, day] = date.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return birthdays.filter((b) => b.month === month && Math.min(b.day, daysInMonth) === day);
}

const MAX_NAMES = 10;

/** One notification for the day: a person's ready message, or home, which lists them, for several. */
export function pushMessage(today: PushBirthday[]): PushMessage {
  // Someone in two of the phone's groups is one person to whoever reads it
  const people = [...new Map(today.map((b) => [b.name, b])).values()];
  if (people.length === 1) {
    const { groupId, memberId, name } = people[0];
    return {
      title: `היום יום ההולדת של ${name}`,
      body: "ברכה מוכנה מחכה לשליחה",
      url: `/group/${encodeURIComponent(groupId)}/message/${encodeURIComponent(memberId)}`,
    };
  }
  const names = people.map((p) => p.name);
  const more = names.length - MAX_NAMES;
  return {
    title: `${people.length} ימי הולדת היום`,
    body: names.slice(0, MAX_NAMES).join(", ") + (more > 0 ? ` ועוד ${more}` : ""),
    url: "/",
  };
}
