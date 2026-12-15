import { create } from "zustand";
import {
  ME,
  NOW,
  groupReply,
  replyFor,
  seedChats,
  seedMessages,
  type Chat,
  type Msg,
  type Tint,
} from "./model";

type Sheet = null | "new" | "info" | "attach";
export type Nav = "home" | "kupy" | "account" | "settings" | "search" | "chats" | "notes" | "options" | "support" | "language" | "purchases" | "premium" | "dashboard" | "communities" | "post" | "login";

export type CharacterDraft = {
  gender: string;
  age: string;
  heritage: string;
};

const OPEN_ACCOUNT = "kupidz-open-account";

export function stayOnAccount() {
  try {
    sessionStorage.setItem(OPEN_ACCOUNT, "1");
  } catch {
    /* ignore */
  }
}

export function takeAccountLanding(): boolean {
  try {
    if (sessionStorage.getItem(OPEN_ACCOUNT) !== "1") return false;
    sessionStorage.removeItem(OPEN_ACCOUNT);
    return true;
  } catch {
    return false;
  }
}

type Call = null | { chatId: string; video: boolean; started: number };

type State = {
  chats: Chat[];
  messages: Msg[];
  selectedId: string | null;
  query: string;
  unreadOnly: boolean;
  draft: string;
  sheet: Sheet;
  nav: Nav;
  accountPulse: number;
  settingsOpen: boolean;
  settingsStart: "menu" | "profile";
  settingsPulse: number;
  call: Call;
  typingChatId: string | null;
  clock: number;
  creating: boolean;
  viewing: string | null;
  viewingId: string | null;
  select: (id: string | null) => void;
  setQuery: (q: string) => void;
  setUnreadOnly: (v: boolean) => void;
  setDraft: (v: string) => void;
  setSheet: (s: Sheet) => void;
  setNav: (nav: Nav) => void;
  setSettingsOpen: (open: boolean) => void;
  openProfileSettings: () => void;
  startCall: (video: boolean) => void;
  endCall: () => void;
  toggleMute: () => void;
  openPerson: (personId: string) => void;
  sendText: () => void;
  sendPhoto: (tint: Tint) => void;
  sendVoice: () => void;
  sendFile: () => void;
  setCreating: (creating: boolean) => void;
  setViewing: (username: string | null, id?: string | null) => void;
  openFriend: (friend: { id: string; name: string }) => void;
  createCharacter: (draft: CharacterDraft) => void;
};

const pending = new Map<string, number>();

let leaveGuard: ((go: () => void) => void) | null = null;

export function setLeaveGuard(guard: ((go: () => void) => void) | null) {
  leaveGuard = guard;
}

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const useMessenger = create<State>((set, get) => ({
  chats: seedChats,
  messages: seedMessages,
  selectedId: null,
  query: "",
  unreadOnly: false,
  draft: "",
  sheet: null,
  nav: "home",
  accountPulse: 0,
  settingsOpen: false,
  settingsStart: "menu",
  settingsPulse: 0,
  call: null,
  typingChatId: null,
  clock: NOW,
  creating: false,
  viewing: null,
  viewingId: null,

  select: (id) => {
    set((s) => ({
      selectedId: id,
      creating: false,
      sheet: null,
      messages: id
        ? s.messages.map((m) =>
            m.chatId === id && m.authorId !== ME && m.status !== "read" ? { ...m, status: "read" } : m,
          )
        : s.messages,
    }));
  },

  setQuery: (query) => set({ query }),
  setUnreadOnly: (unreadOnly) => set({ unreadOnly }),
  setDraft: (draft) => set({ draft }),
  setSheet: (sheet) => set({ sheet }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  openProfileSettings: () => {
    const go = () =>
      set((s) => ({
        nav: "settings",
        settingsStart: "menu",
        settingsPulse: s.settingsPulse + 1,
        settingsOpen: true,
        sheet: null,
        viewing: null,
        viewingId: null,
      }));
    if (leaveGuard) leaveGuard(go);
    else go();
  },
  setNav: (nav) => {
    const go = () =>
      set((s) => ({
        nav,
        sheet: null,
        query: nav === "search" ? s.query : "",
        selectedId: nav === "chats" ? s.selectedId : null,
        accountPulse: nav === "account" ? s.accountPulse + 1 : s.accountPulse,
        settingsOpen: nav === "settings",
        settingsStart: nav === "settings" ? "profile" : s.settingsStart,
        settingsPulse: nav === "settings" ? s.settingsPulse + 1 : s.settingsPulse,
        viewing: null,
        viewingId: null,
      }));
    if (leaveGuard) leaveGuard(go);
    else go();
  },

  startCall: (video) => {
    const chatId = get().selectedId;
    if (!chatId) return;
    set({ call: { chatId, video, started: Date.now() }, sheet: null });
  },

  endCall: () => set({ call: null }),

  toggleMute: () => {
    const id = get().selectedId;
    if (!id) return;
    set((s) => ({
      chats: s.chats.map((c) => (c.id === id ? { ...c, muted: !c.muted } : c)),
    }));
  },

  openPerson: (personId) => {
    const existing = get().chats.find((c) => !c.group && c.memberIds.length === 1 && c.memberIds[0] === personId);
    if (existing) {
      get().select(existing.id);
      return;
    }
    const chat: Chat = {
      id: uid("c"),
      title: personId,
      memberIds: [personId],
      muted: false,
      group: false,
      box: "primary",
    };
    const personName = personId.charAt(0).toUpperCase() + personId.slice(1);
    chat.title = personName;
    set((s) => ({ chats: [chat, ...s.chats] }));
    get().select(chat.id);
  },

  sendText: () => {
    const text = get().draft.trim();
    const chatId = get().selectedId;
    if (!text || !chatId) return;
    pushOutgoing(set, get, { chatId, kind: "text", text });
    set({ draft: "" });
  },

  sendPhoto: (tint) => {
    const chatId = get().selectedId;
    if (!chatId) return;
    pushOutgoing(set, get, { chatId, kind: "photo", text: "Photo", tint });
    set({ sheet: null });
  },

  sendVoice: () => {
    const chatId = get().selectedId;
    if (!chatId) return;
    const secs = 3 + Math.floor(Math.random() * 9);
    pushOutgoing(set, get, { chatId, kind: "voice", text: `0:${secs.toString().padStart(2, "0")}` });
  },

  sendFile: () => {
    const chatId = get().selectedId;
    if (!chatId) return;
    pushOutgoing(set, get, { chatId, kind: "text", text: "Notes.pdf" });
    set({ sheet: null });
  },

  setCreating: (creating) => set({ creating, sheet: null, ...(creating ? { selectedId: null, nav: "chats" as const, viewing: null, viewingId: null } : {}) }),

  setViewing: (viewing, id) => set({ viewing, viewingId: viewing ? id || null : null }),

  openFriend: (friend) => {
    const id = `u-${friend.id}`;
    set((s) => {
      const exists = s.chats.some((chat) => chat.id === id);
      return {
        chats: exists
          ? s.chats
          : [{ id, title: friend.name, memberIds: [friend.id], muted: false, group: false, box: "persona" }, ...s.chats],
        selectedId: id,
        nav: "chats",
        creating: false,
        sheet: null,
        viewing: null,
        viewingId: null,
      };
    });
  },

  createCharacter: (draft) => {
    const chat: Chat = {
      id: uid("c"),
      title: [draft.gender, draft.age, draft.heritage].filter(Boolean).join(" · ") || "New character",
      memberIds: [],
      muted: false,
      group: false,
      box: "persona",
    };
    set((s) => ({ chats: [chat, ...s.chats], creating: false, selectedId: chat.id, sheet: null }));
  },
}));

function pushOutgoing(
  set: (partial: Partial<State> | ((s: State) => Partial<State>)) => void,
  get: () => State,
  partial: Pick<Msg, "chatId" | "kind" | "text"> & { tint?: Tint },
) {
  const id = uid("m");
  const msg: Msg = {
    id,
    chatId: partial.chatId,
    authorId: ME,
    kind: partial.kind,
    text: partial.text,
    tint: partial.tint,
    at: Date.now(),
    status: "sent",
  };
  set((s) => ({
    messages: [...s.messages, msg],
    clock: Date.now(),
    chats: [s.chats.find((c) => c.id === partial.chatId)!, ...s.chats.filter((c) => c.id !== partial.chatId)].filter(
      Boolean,
    ),
  }));

  window.setTimeout(() => {
    set((s) => ({
      messages: s.messages.map((m) => (m.id === id ? { ...m, status: "delivered" } : m)),
    }));
  }, 450);

  const chat = get().chats.find((c) => c.id === partial.chatId);
  if (!chat || chat.muted || chat.box !== "persona") return;
  if (Math.random() > 0.5) return;

  const prev = pending.get(partial.chatId);
  if (prev) window.clearTimeout(prev);

  const wait = 700 + Math.min(partial.text.length * 18, 900);
  pending.set(
    partial.chatId,
    window.setTimeout(() => {
      set({ typingChatId: partial.chatId });
      pending.set(
        partial.chatId,
        window.setTimeout(async () => {
          const fresh = get().chats.find((c) => c.id === partial.chatId);
          if (!fresh) return;
          const history = get().messages
            .filter((m) => m.chatId === partial.chatId)
            .slice(-10)
            .map((m) => ({ role: m.authorId === ME ? "user" : "assistant", content: m.text }));
          let replyText = "hey";
          try {
            const res = await fetch("/api/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                messages: history,
                persona: { name: fresh.title },
              }),
            });
            if (res.ok) {
              const data = await res.json();
              replyText = data.text || replyText;
            }
          } catch {
            replyText = "sorry, can't talk right now";
          }
          const incoming: Msg = {
            id: uid("m"),
            chatId: partial.chatId,
            authorId: fresh.memberIds[0],
            kind: "text",
            text: replyText,
            at: Date.now(),
            status: get().selectedId === partial.chatId ? "read" : "delivered",
          };
          set((s) => ({
            typingChatId: null,
            clock: Date.now(),
            messages: [
              ...s.messages.map((m) => (m.id === id ? { ...m, status: "read" as const } : m)),
              incoming,
            ],
          }));
        }, 900),
      );
    }, wait),
  );
}
