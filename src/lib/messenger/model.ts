export const NOW = Date.UTC(2026, 9, 2, 21, 26, 0);

export type Tint = "accent" | "ink" | "stone";

export type Person = {
  id: string;
  name: string;
  about: string;
  online: boolean;
  tint: Tint;
};

export type MsgKind = "text" | "photo" | "voice";

export type Msg = {
  id: string;
  chatId: string;
  authorId: string;
  kind: MsgKind;
  text: string;
  tint?: Tint;
  at: number;
  status?: "sent" | "delivered" | "read";
};

export type Chat = {
  id: string;
  title: string;
  memberIds: string[];
  muted: boolean;
  group: boolean;
  box?: "primary" | "persona" | "request";
};

const min = 60_000;
const hour = 60 * min;

export const ME = "me";

export const people: Person[] = [
  { id: "maya", name: "Maya", about: "Door's usually unlocked.", online: true, tint: "accent" },
  { id: "jules", name: "Jules", about: "Weeknights only.", online: true, tint: "ink" },
  { id: "noah", name: "Noah", about: "Recording.", online: false, tint: "stone" },
  { id: "aria", name: "Aria", about: "Call, don't text, if it's late.", online: true, tint: "accent" },
  { id: "leo", name: "Leo", about: "lowercase on purpose.", online: false, tint: "ink" },
  { id: "priya", name: "Priya", about: "New here.", online: false, tint: "stone" },
  { id: "owen", name: "Owen", about: "Gym, then home.", online: true, tint: "ink" },
];

export const seedChats: Chat[] = [];

export const seedMessages: Msg[] = [];

const zone = "America/Toronto";

function dayKey(at: number) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

export function formatClock(at: number) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
}

export function formatListTime(at: number, now = NOW) {
  const diff = now - at;
  if (diff < min) return "Now";
  if (dayKey(at) === dayKey(now)) return formatClock(at);
  const y = new Date(now - 24 * hour);
  if (dayKey(at) === dayKey(y.getTime())) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" }).format(at);
}

export function formatDayLabel(at: number, now = NOW) {
  if (dayKey(at) === dayKey(now)) return "Today";
  const y = new Date(now - 24 * hour);
  if (dayKey(at) === dayKey(y.getTime())) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    month: "short",
    day: "numeric",
  }).format(at);
}

export function personById(id: string) {
  return people.find((p) => p.id === id);
}

export function lastMessage(messages: Msg[], chatId: string) {
  const list = messages.filter((m) => m.chatId === chatId);
  return list[list.length - 1];
}

export function unreadCount(messages: Msg[], chatId: string) {
  const list = messages.filter((m) => m.chatId === chatId);
  let n = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i];
    if (m.authorId === ME) break;
    if (m.status !== "read") n += 1;
    else break;
  }
  return n;
}

export function previewText(m: Msg | undefined, chat: Chat) {
  if (!m) return "No messages yet";
  const who = m.authorId === ME ? "You" : chat.group ? personById(m.authorId)?.name : null;
  const body = m.kind === "photo" ? "Photo" : m.kind === "voice" ? `Voice message ${m.text}` : m.text;
  return who ? `${who}: ${body}` : body;
}

const replies: Record<string, string[]> = {
  maya: ["Ok, I'll be here.", "Text me when you're downstairs.", "Don't forget the charger.", "Haha. Fine."],
  jules: ["Fair.", "I'll send the pin.", "Weeknight. Trust me.", "Noted."],
  noah: ["On it.", "Give me an hour.", "Yeah that works.", "Listening back now."],
  aria: ["I'll wait.", "Call me.", "Ten minutes is never ten.", "Ok."],
  leo: ["lol", "for real", "anyway", "say less"],
  priya: ["Hey.", "Just saw this.", "What's up?"],
  owen: ["Bet.", "After the gym.", "Send the address."],
};

export function replyFor(authorId: string, text: string) {
  const pool = replies[authorId] ?? ["Got it."];
  const q = text.includes("?");
  if (q) return pool[0];
  const i = Math.abs(hash(text)) % pool.length;
  return pool[i];
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export function groupReply(memberIds: string[], text: string) {
  const id = memberIds[Math.abs(hash(text)) % memberIds.length];
  return { id, text: replyFor(id, text) };
}
