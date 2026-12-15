import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Bell,
  BellOff,
  Camera,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Eye,
  FileText,
  House,
  Copy,
  Heart,
  Image as ImageIcon,
  Languages,
  Mail,
  MessageCircle,
  Mic,
  MicOff,
  MoreHorizontal,
  Phone,
  PhoneOff,
  Plus,
  Search,
  Settings,
  Bookmark,
  Send,
  Share,
  ShoppingBag,
  Sparkles,
  User,
  Star,
  ThumbsUp,
  Users,
  SquarePen,
  Video,
  X,
} from "lucide-react";
import { Avatar } from "./avatar";
import { AccountPanel, applyCreatorFlag, isCreatorAccount, Purchases, setCreatorAccount, SettingsScreen, SignInCard, subscribeCreator } from "./account";
import { FriendProfile } from "./friends";
import { loadNotifications, markNotificationsSeen, listFollowing, listFriends, setFollow, type AppNote } from "@/lib/auth/friends";
import { loadInbox, loadThread, markThreadSeen, sendDm } from "@/lib/auth/dm";
import { closeDm, openDm, publishInbox, publishThread, useDmActive, useDmInbox, useDmThread } from "@/lib/messenger/dm-store";
import { addToBoard, createBoard, recordHistory, removeFromBoard, toggleBoard, toggleLike, useLibrary } from "@/lib/collections";
import { closeMedia, openMedia, useMedia } from "@/lib/viewer";
import { CharacterStudio } from "./studio";
import {
  formatClock,
  formatDayLabel,
  formatListTime,
  lastMessage,
  ME,
  personById,
  previewText,
  unreadCount,
  type Msg,
  type Tint,
} from "@/lib/messenger/model";
import { useMessenger, takeAccountLanding } from "@/lib/messenger/store";
import { languages, setLang, getLang, text, useI18n } from "@/lib/i18n";
import { searchPeople, type PersonHit } from "@/lib/search-catalog";
import { acceptServerTheme, applyTheme, getTheme, setTheme } from "@/lib/theme";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { authClient, signOut } from "@/lib/auth/client";

export function Kupidz({ profileUsername, profileId }: { profileUsername?: string; profileId?: string }) {
  const selectedId = useMessenger((s) => s.selectedId);
  const nav = useMessenger((s) => s.nav);
  const kupySectionNow = useKupySection();
  const settingsOpen = useMessenger((s) => s.settingsOpen);
  const viewing = useMessenger((s) => s.viewing);
  const viewingId = useMessenger((s) => s.viewingId);
  const setViewing = useMessenger((s) => s.setViewing);
  const call = useMessenger((s) => s.call);
  const creating = useMessenger((s) => s.creating);
  const dmPeer = useDmActive();
  const inChat = nav === "chats" && (Boolean(selectedId) || Boolean(dmPeer));
  const threadOpen = nav === "chats" && (Boolean(selectedId) || Boolean(dmPeer) || creating);
  const setNav = useMessenger((s) => s.setNav);
  const { user, isPending } = useCurrentUserState();
  const notes = useNotes();
  const [genderPref, setGenderPref] = useState<("female" | "male" | "trans")[]>(() => {
    try { const raw = localStorage.getItem("kupidz-gender-pref"); return raw ? JSON.parse(raw) : ["female"]; } catch { return ["female"]; }
  });
  const [homeTab, setHomeTab] = useState<HomeTab>("foryou");
  const [subscribed, setSubscribedState] = useState<"plus" | "max" | null>(() => {
    try { return localStorage.getItem("kupidz-sub") as "plus" | "max" | null; } catch { return null; }
  });
  function setSubscribed(v: "plus" | "max" | null) {
    setSubscribedState(v);
    if (v) localStorage.setItem("kupidz-sub", v);
    else localStorage.removeItem("kupidz-sub");
  }
  function toggleGender(g: "female" | "male" | "trans") {
    setGenderPref((prev) => {
      const next = prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g];
      localStorage.setItem("kupidz-gender-pref", JSON.stringify(next));
      return next;
    });
  }

  useEffect(() => {
    if (profileUsername) setViewing(profileUsername, profileId);
  }, [profileUsername, profileId, setViewing]);

  useEffect(() => {
    const userId = user?.id ?? "";
    if (!userId) {
      publishNotes([]);
      return;
    }
    let alive = true;
    const pull = () => {
      const stamp = noteStamp;
      void loadNotifications()
        .then((page) => {
          if (alive && stamp === noteStamp) publishLatestNotes(page.notes, page.more);
        })
        .catch(() => undefined);
    };
    pull();
    const timer = window.setInterval(pull, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [user?.id]);

  useEffect(() => {
    const userId = user?.id ?? "";
    const peerId = dmPeer?.id ?? "";
    if (!userId) {
      publishInbox([]);
      publishThread([]);
      return;
    }
    let alive = true;
    const pull = () => {
      void (async () => {
        if (peerId && nav === "chats") {
          try {
            await markThreadSeen({ data: { userId: peerId } });
          } catch {
            /* still refresh the thread */
          }
        }
        try {
          const rows = await loadInbox();
          if (alive) publishInbox(rows);
        } catch {
          /* keep the last inbox */
        }
        if (!peerId) return;
        try {
          const rows = await loadThread({ data: { userId: peerId } });
          if (alive) publishThread(rows);
        } catch {
          /* keep the open thread */
        }
      })();
    };
    pull();
    const timer = window.setInterval(pull, 3000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [user?.id, dmPeer?.id, nav]);

  useEffect(() => {
    if (nav !== "notes" || !notes.some((note) => note.kind !== "message" && !note.seen)) return;
    let alive = true;
    void markNotificationsSeen({ data: { skip: "message" } }).then(() => {
      if (!alive) return;
      publishNotes(noteCache.map((note) => (note.kind === "message" ? note : { ...note, seen: true })));
    });
    return () => {
      alive = false;
    };
  }, [nav, notes]);

  useEffect(() => {
    applyTheme(getTheme());
    if (!profileUsername && takeAccountLanding()) setNav("account");
  }, [setNav, profileUsername]);

  useEffect(() => {
    if (isPending || !user || user.isDevFallback) return;
    if (user.theme === "dark" || user.theme === "light") acceptServerTheme(user.theme);
    if (user.lang && languages.some((item) => item.id === user.lang) && getLang() !== user.lang) setLang(user.lang as (typeof languages)[number]["id"]);
  }, [isPending, user]);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      applyCreatorFlag(false);
      return;
    }
    if (user.creator) {
      applyCreatorFlag(true);
      return;
    }
    let legacy = false;
    try {
      legacy = window.localStorage.getItem("kupidz-creator") === "1" && window.localStorage.getItem("kupidz-creator-moved") !== "1";
    } catch {
      legacy = false;
    }
    if (legacy && !user.isDevFallback) {
      void setCreatorAccount(true);
      return;
    }
    applyCreatorFlag(user.isDevFallback ? isCreatorAccount() : false);
  }, [isPending, user?.id, user?.creator, user?.isDevFallback]);

  return (
    <div className="k-app relative flex h-dvh w-full overflow-hidden bg-surface text-ink">
      {nav === "login" ? (
        <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center p-6">
          <SignInCard />
        </div>
      ) : (
        <>
          <SideNav compact={nav === "chats" || nav === "purchases"} genderPref={genderPref} toggleGender={toggleGender} subscribed={subscribed} setSubscribed={setSubscribed} />
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            {nav === "settings" ? null : <TopBar nav={nav} genderPref={genderPref} toggleGender={toggleGender} homeTab={homeTab} setHomeTab={setHomeTab} />}
            <div className="flex min-h-0 min-w-0 flex-1">
              {viewing ? (
                <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
                  <FriendProfile username={viewing} userId={viewingId || profileId} />
                </div>
              ) : nav === "chats" ? (
                <>
                  <ChatList hiddenOnMobile={threadOpen} />
                  {creating ? (
                    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                      <CharacterStudio />
                    </section>
                  ) : (
                    <Thread hiddenOnMobile={!inChat} />
                  )}
                </>
              ) : nav === "home" ? (
                <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
                  <HomeFeed tab={homeTab} />
                </div>
              ) : nav === "communities" ? (
                <div className="k-feed-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">
                  <CommunitiesPage />
                </div>
              ) : nav === "kupy" ? (
                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                  <KupyPage />
                </div>
              ) : nav === "dashboard" ? (
                <DashboardPage />
              ) : nav === "purchases" ? (
                <PurchasesPage />
              ) : (
                <>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    {nav === "account" ? <AccountPanel /> : null}
                    {nav === "settings" ? <SettingsScreen /> : null}
                    {nav === "notes" ? <PhoneNotifications /> : null}
                    {nav === "search" ? <SearchPanel /> : null}
                    {nav === "options" ? <OptionsPanel /> : null}
                    {nav === "support" ? <SupportPanel /> : null}
                    {nav === "language" ? <LanguagePanel /> : null}
                  </div>
                  {nav === "account" && !settingsOpen ? null : null}
                </>
              )}
            </div>
            <TabBar hidden={threadOpen} />
          </div>
        </>
      )}
      {call ? <CallOverlay /> : null}
      <MediaViewer />
    </div>
  );
}

function MessageCount({ count }: { count: number }) {
  if (count < 1) return null;
  return (
    <span className="absolute -top-2 -right-2.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FE2C55] px-1 text-[11px] font-bold leading-none text-white">
      {count > 9 ? "9+" : count}
    </span>
  );
}

function SideNav({ compact, genderPref, toggleGender, subscribed, setSubscribed }: { compact: boolean; genderPref: ("female" | "male" | "trans")[]; toggleGender: (g: "female" | "male" | "trans") => void; subscribed: "plus" | "max" | null; setSubscribed: (v: "plus" | "max" | null) => void }) {
  const nav = useMessenger((s) => s.nav);
  const setNav = useMessenger((s) => s.setNav);
  const setViewing = useMessenger((s) => s.setViewing);
  const { user } = useCurrentUserState();
  const [menuOpen, setMenuOpen] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const threads = useKupyThreads();
  const section = useKupySection();
  const activeThreadId = useActiveThreadId();
  const opened = useOpenKupy();
  const [, setAgoTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setAgoTick((n) => n + 1), 30000);
    return () => window.clearInterval(id);
  }, []);
  const go = (next: Parameters<typeof setNav>[0]) => {
    setViewing(null);
    setNav(next);
  };
  const chats = [...threads].sort((a, b) => b.updated - a.updated);
  const [chatsOpen, setChatsOpen] = useState(true);
  const kupiesOn = nav === "kupy" && section !== "chat" && section !== "open";

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  return (
    <nav className="flex h-full w-56 shrink-0 flex-col border-r border-line bg-surface px-4 pt-3 pb-4">
      <button type="button" onClick={() => go("home")} className="mb-6 flex items-center gap-3 pl-4 py-1">
        <img src="/logo.png" alt="" className="size-9 shrink-0 rounded-lg object-contain p-0.5 -ml-1" />
        <span className="mt-1 inline-flex origin-left scale-x-[1.12] scale-y-[1.35] gap-[0.16em] text-lg font-semibold leading-none">
          <span>My</span>
          <span>Hot</span>
          <span>Clone</span>
        </span>
      </button>
      <div className="flex flex-col gap-2">
        <NavItem label="Home" active={nav === "home"} onClick={() => go("home")} icon={<HomeMark />} />
        <NavItem label="Notifications" active={nav === "notes"} onClick={() => go("notes")} icon={<BellMark />} />
        <NavItem label="Cults" active={nav === "communities"} onClick={() => go("communities")} icon={<PeopleMark />} />
        <div className={`group/row flex items-center rounded-xl px-4 py-2.5 text-xl transition-colors duration-300 ${kupiesOn ? "font-semibold text-[#FFC000]" : "text-white/55 hover:bg-white/10"}`}>
          <button type="button" onClick={() => { setKupySection("featured"); go("kupy"); }} className={`flex min-w-0 flex-1 items-center gap-3 text-left ${kupiesOn ? "" : "group-hover/row:text-white"}`}>
            <Heart className={`size-7 shrink-0 ${kupiesOn ? "fill-[#FFC000]" : ""}`} />
            Clones
          </button>
          {chats.length > 0 ? (
            <button type="button" aria-label={chatsOpen ? "Hide chats" : "Show chats"} onClick={() => setChatsOpen((open) => !open)} className={`ml-1 shrink-0 ${kupiesOn ? "" : "hover:text-white"}`}>
              {chatsOpen ? <ChevronDown className="size-5" /> : <ChevronUp className="size-5" />}
            </button>
          ) : null}
        </div>
        {chatsOpen && section === "open" && opened && !threads.some((thread) => thread.id === `thread-${opened.id}`) ? (
          <button
            type="button"
            onClick={() => { setKupySection("open"); go("kupy"); }}
            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left"
          >
            {opened.image ? (
              <img src={opened.image} alt="" className="size-10 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[#F5C518]">
                <Heart className="size-4 fill-white text-white" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{opened.name}</span>
              <span className="block truncate text-xs text-muted">Profile</span>
            </span>
          </button>
        ) : null}
        {chatsOpen ? chats.map((thread) => {
          const last = thread.lines[thread.lines.length - 1];
          const preview = last ? `${last.mine ? "You: " : ""}${last.text || (last.media?.kind === "video" ? "Video" : last.media ? "Photo" : "")}` : "No messages yet";
          const onThis = nav === "kupy" && ((section === "chat" && activeThreadId === thread.id) || (section === "open" && opened?.id === thread.id.slice("thread-".length)));
          return (
            <div key={thread.id} className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-2 ${onThis ? "bg-white/10" : ""}`}>
              <button type="button" onClick={() => openThreadProfile(thread)} className="shrink-0 rounded-full ring-2 ring-transparent transition hover:ring-white/70">
                {thread.image ? (
                  <img src={thread.image} alt="" className="size-10 rounded-full object-cover" />
                ) : (
                  <span className="inline-flex size-10 items-center justify-center rounded-full bg-[#F5C518]">
                    <Heart className="size-4 fill-white text-white" />
                  </span>
                )}
              </button>
              <button type="button" onClick={() => { focusKupyThread(thread.id); go("kupy"); }} className="min-w-0 flex-1 text-left">
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-semibold">{thread.name}</span>
                    {thread.unread ? <span className="size-2 shrink-0 rounded-full bg-[#FFC000]" /> : null}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">{ago(last?.at ?? thread.updated)}</span>
                </span>
                {thread.typing ? <TypingDots /> : <span className="block truncate text-xs text-muted">{preview}</span>}
              </button>
            </div>
          );
        }) : null}
      </div>
      <div className="mt-auto flex w-full flex-col gap-3">
        {user ? (
          <button type="button" onClick={() => subscribed ? go("dashboard") : setSubOpen(true)} className={`relative flex items-center justify-center gap-2 overflow-hidden rounded-full py-4 text-sm font-bold tracking-tight transition-transform active:scale-[0.98] ${subscribed ? "border border-[#FFC000] text-[#FFC000] hover:bg-[#FFC000]/10" : "k-premium text-black"}`}>
            {subscribed ? (
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
            ) : null}
            <span className="relative z-[1]">{subscribed ? "Dashboard" : "Upgrade to Premium"}</span>
          </button>
        ) : null}
        {user ? (
          <div className="relative" ref={menuRef}>
            <button type="button" onClick={() => go("account")} className="flex w-full items-center gap-3 rounded-full border border-line px-4 py-3 hover:bg-white/5 transition-colors">
              <img src="/default-avatar.png" alt="" className="size-11 rounded-full object-cover" />
              <div className="flex-1 text-center">
                <p className="text-sm font-semibold">{user?.displayName || "Admin"}</p>
                <p className="text-xs text-muted">@{user?.username || "admin"}</p>
              </div>
              <button type="button" onClick={(e) => { e.stopPropagation(); setMenuOpen(!menuOpen); }} className="shrink-0 text-muted hover:text-white transition-colors">
                <Settings className="size-6" />
              </button>
            </button>
            {menuOpen ? (
              <div className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-xl border border-line bg-[#1a1a1a] shadow-lg">
                <button type="button" onClick={() => { setMenuOpen(false); go("settings"); }} className="w-full px-4 py-2.5 text-left text-sm hover:bg-white/5">Settings</button>
                <button type="button" onClick={() => { setMenuOpen(false); sessionStorage.clear(); localStorage.removeItem("kupidz-sub"); window.location.href = "/logout"; }} className="w-full px-4 py-2.5 text-left text-sm text-red-500 hover:bg-white/5">Log out</button>
              </div>
            ) : null}
          </div>
        ) : (
          <button type="button" onClick={() => setNav("login")} className="flex w-full items-center justify-center rounded-full border border-white/40 py-4 text-sm font-semibold hover:bg-white/5 transition-colors">
            Log in
          </button>
        )}
      </div>
      {subOpen ? <PremiumModal onClose={() => setSubOpen(false)} onPick={setSubscribed} /> : null}
    </nav>
  );
}

function NavItem({ label, active, onClick, icon }: { label: string; active: boolean; onClick: () => void; icon: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`group flex items-center gap-3 rounded-xl px-4 py-2.5 text-xl transition-colors duration-300 ${active ? "font-semibold text-[#FFC000]" : "text-white/55 hover:bg-white/10 hover:text-white"}`}>
      <span className="size-7 shrink-0 [&>svg]:size-7">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function HomeMark() {
  const active = useMessenger((s) => s.nav) === "home";
  if (!active) return <House />;
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M4 10.4 12 3.2l8 7.2V20a1 1 0 0 1-1 1h-4.4v-6.6H9.4V21H5a1 1 0 0 1-1-1z" />
    </svg>
  );
}

function BellMark() {
  const active = useMessenger((s) => s.nav) === "notes";
  if (!active) return <Bell />;
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M12 3.2a.9.9 0 0 1 .9.9v.25a5.6 5.6 0 0 1 4.9 5.55c0 2.05.62 3.15 1.28 4 .35.48.52.86.52 1.25 0 .66-.5 1.15-1.15 1.15H5.55c-.65 0-1.15-.49-1.15-1.15 0-.39.17-.77.52-1.25.66-.85 1.28-1.95 1.28-4A5.6 5.6 0 0 1 11.1 4.35V4.1a.9.9 0 0 1 .9-.9z" />
      <path fill="currentColor" d="M9.2 17.6a2.8 2.8 0 0 0 5.6 0z" />
    </svg>
  );
}

function PeopleMark() {
  const active = useMessenger((s) => s.nav) === "communities";
  if (!active) return <Users />;
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <circle cx="9" cy="8" r="3.1" fill="currentColor" />
      <circle cx="16.6" cy="9" r="2.35" fill="currentColor" />
      <path fill="currentColor" d="M3.2 19.4c.45-3.15 2.85-4.9 5.8-4.9s5.35 1.75 5.8 4.9z" />
      <path fill="currentColor" d="M14.4 15c1.55.25 2.9 1.05 3.7 2.35.35.6.55 1.25.55 1.95h2.05c-.25-2.15-1.7-3.55-3.85-4.15-.75-.2-1.55-.3-2.45-.15z" />
    </svg>
  );
}

function OldSideNav({ compact, genderPref, toggleGender }: { compact: boolean; genderPref: ("female" | "male" | "trans")[]; toggleGender: (g: "female" | "male" | "trans") => void }) {
  const nav = useMessenger((s) => s.nav);
  const setNav = useMessenger((s) => s.setNav);
  const { t } = useI18n();
  const [posting, setPosting] = useState(false);
  const creator = useSyncExternalStore(subscribeCreator, isCreatorAccount, () => false);
  const unreadChats = useDmInbox().filter((row) => row.unread > 0).length;

  return (
    <nav className={`k-side-nav h-full shrink-0 flex-col border-r border-line bg-surface pt-4 pl-16 ${compact ? "w-[10.5rem] pr-3" : "w-[22.5rem] pr-3"}`}>
      <button type="button" onClick={goHome} className="mb-3 flex h-14 shrink-0 items-center gap-2 pl-8">
        <img src="/logo.png" alt="MyHotClone" className="-ml-1 size-9 shrink-0 rounded-lg object-cover" />
        <div className="ml-auto flex items-center gap-1 pr-2">
          {(["female", "male", "trans"] as const).map((g) => (
            <button key={g} type="button" onClick={(e) => { e.stopPropagation(); toggleGender(g); }} className="flex size-7 items-center justify-center rounded-full hover:bg-black/5">
              <GenderIcon type={g} active={genderPref.includes(g)} size={16} />
            </button>
          ))}
        </div>
      </button>
      <SideLink compact={compact} label={t("home")} active={nav === "home"} onClick={goHome}>
        <House className="size-7 shrink-0" />
      </SideLink>
      <SideLink compact={compact} label={t("communities")} active={nav === "communities"} onClick={() => setNav("communities")}>
        <Users className="size-7 shrink-0" />
      </SideLink>
      <SideLink compact={compact} label={t("kupy")} active={nav === "kupy"} onClick={() => setNav("kupy")}>
        <Sparkles className="size-7 shrink-0" />
      </SideLink>
      <SideLink compact={compact} label={t("messages")} active={nav === "chats"} onClick={() => setNav("chats")}>
        <span className="relative">
          <MessageCircle className="size-7 shrink-0" />
          <MessageCount count={unreadChats} />
        </span>
      </SideLink>
      <SideLink compact={compact} label={t("collection")} active={nav === "purchases"} onClick={() => setNav("purchases")}>
        <ShoppingBag className="size-7 shrink-0" />
      </SideLink>
      <SideLink compact={compact} label={t("settings")} active={nav === "settings"} onClick={() => setNav("settings")}>
        <Settings className="size-7 shrink-0" />
      </SideLink>
      <SideLink compact={compact} label="Dashboard" active={nav === "dashboard"} onClick={() => setNav("dashboard")}>
        <Settings className="size-7 shrink-0" />
      </SideLink>
      <SideLink compact={compact} label={t("editProfile")} active={nav === "account"} onClick={() => setNav("account")}>
        <User className="size-7 shrink-0" />
      </SideLink>
      {creator ? (
        <button
          type="button"
          onClick={() => setPosting(true)}
          className={`mt-auto mb-5 ml-8 inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-white font-semibold text-black ${compact ? "w-12" : "gap-2 px-5"}`}
        >
          <Plus className="size-5" />
          {compact ? null : t("newPost")}
        </button>
      ) : null}
      {posting && creator ? <CreatePost onClose={() => setPosting(false)} /> : null}
    </nav>
  );
}

function GenderIcon({ type, active, size = 20 }: { type: "female" | "male" | "trans"; active?: boolean; size?: number }) {
  const symbol = type === "female" ? "♀" : type === "male" ? "♂" : "⚧";
  if (!active) {
    return <span style={{ color: "white", fontSize: size, fontWeight: 500 }}>{symbol}</span>;
  }
  if (type === "trans") {
    return (
      <span style={{ fontSize: size, fontWeight: 900, background: "linear-gradient(180deg, #5BCEFA 0%, #5BCEFA 35%, #FFFFFF 50%, #FF69B4 65%, #FF69B4 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
        {symbol}
      </span>
    );
  }
  const color = type === "female" ? "#FF69B4" : "#4A90D9";
  return <span style={{ color, fontSize: size, fontWeight: 900 }}>{symbol}</span>;
}

function SideLink({
  label,
  active,
  compact,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  compact: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`flex h-14 shrink-0 items-center gap-4 rounded-full pr-4 pl-8 text-left text-xl ${active ? "font-semibold text-accent" : "font-medium"}`}
    >
      {children}
      {compact ? null : label}
    </button>
  );
}

function TabBar({ hidden }: { hidden: boolean }) {
  const nav = useMessenger((s) => s.nav);
  const setNav = useMessenger((s) => s.setNav);
  const { t } = useI18n();
  const [posting, setPosting] = useState(false);
  const creator = useSyncExternalStore(subscribeCreator, isCreatorAccount, () => false);
  const unseen = useNotes().filter((note) => note.kind !== "message" && !note.seen).length;
  const unreadChats = useDmInbox().filter((row) => row.unread > 0).length;

  return (
    <>
    <nav
      className={`k-tabbar h-16 shrink-0 items-stretch border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]`}
      hidden={hidden}
    >
      <Tab label={t("home")} active={nav === "home"} onClick={goHome}>
        <House className="size-6" />
      </Tab>
      <Tab label={t("collection")} active={nav === "purchases"} onClick={() => setNav("purchases")}>
        <ShoppingBag className="size-6" />
      </Tab>
      {creator ? (
        <Tab label={t("newPost")} onClick={() => setPosting(true)}>
          <Plus className="size-7" />
        </Tab>
      ) : null}
      <Tab label={t("messages")} active={nav === "chats"} onClick={() => setNav("chats")}>
        <span className="relative">
          <MessageCircle className="size-6" />
          <MessageCount count={unreadChats} />
        </span>
      </Tab>
      <Tab label={t("notifications")} active={nav === "notes"} onClick={() => setNav("notes")}>
        <span className="relative">
          <Bell className="size-6" />
          {unseen > 0 ? (
            <span className="absolute -top-1.5 -right-2 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
              {unseen}
            </span>
          ) : null}
        </span>
      </Tab>
      <Tab label={t("account")} active={nav === "account"} onClick={() => setNav("account")}>
        <User className="size-6" />
      </Tab>
    </nav>
    {posting && creator ? <CreatePost onClose={() => setPosting(false)} /> : null}
    </>
  );
}

function Tab({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
        active ? "text-accent" : "text-muted"
      }`}
    >
      {children}
      {label}
    </button>
  );
}

function CommunitiesPage() {
  const [open, setOpen] = useState<Cult | null>(null);
  if (open) return <CultPage cult={open} onBack={() => setOpen(null)} />;
  return (
    <section className="relative min-w-0 flex-1 bg-surface">
      <div className="pb-10 pt-16">
        <FeaturedCommunities onOpen={setOpen} />
        {communityRows.map((row) => <CommunityRow key={row.id} title={row.name} items={row.items} onOpen={setOpen} />)}
      </div>
    </section>
  );
}

const SAMPLE_KUPIES = [
  { id: "1", name: "Maya", age: 24, heritage: "Asian", price: 4.99, bio: "Soft voice, late night talks", featured: true },
  { id: "2", name: "Jules", age: 28, heritage: "Black", price: 5.99, bio: "Confident and direct" },
  { id: "3", name: "Aria", age: 22, heritage: "White", price: 3.99, bio: "Playful and curious" },
  { id: "4", name: "Leo", age: 31, heritage: "Latino", price: 6.99, bio: "Calm and attentive" },
  { id: "5", name: "Priya", age: 26, heritage: "South Asian", price: 4.99, bio: "Warm and teasing" },
  { id: "6", name: "Owen", age: 25, heritage: "White", price: 5.49, bio: "Rough around the edges" },
];

function KupyPage() {
  const section = useKupySection();
  const openedKupy = useOpenKupy();
  const [owned] = useState<string[]>([]);
  const thread = useActiveThread();
  if (section === "chat" && thread) return <KupyChatPage thread={thread} />;
  if (section === "open" && openedKupy) return <KupyPublicProfile kupy={openedKupy} />;

  return (
    <section className="min-h-0 flex-1 overflow-y-auto bg-surface px-6 pt-16 pb-6">
      <KupyRow title="Featured" items={SAMPLE_KUPIES} owned={owned} onOpen={openListedKupy} />
      <KupyRow title="AI versions of real people" items={REAL_PEOPLE} owned={owned} onOpen={openListedKupy} />
      {COMMUNITY_GENRES.map((genre) => (
        <KupyRow key={genre.name} title={genre.name} items={genre.items} owned={owned} onOpen={openListedKupy} />
      ))}
    </section>
  );
}

function KupyRow({
  title,
  items,
  owned,
  onOpen,
}: {
  title: string;
  items: { id: string; name: string; price: number; age?: number; heritage?: string; bio?: string }[];
  owned: string[];
  onOpen: (kupy: { id: string; name: string; price: number; age?: number; heritage?: string; bio?: string }) => void;
}) {
  return (
    <div className="mb-8">
      <p className="mb-3 text-xs font-medium tracking-wider text-muted">{title}</p>
      <div className="grid grid-cols-5 gap-4">
        {items.map((kupy) => (
          <button key={kupy.id} type="button" onClick={() => onOpen(kupy)} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#1a1a1a] text-left">
            <span className="flex size-full items-center justify-center text-3xl font-bold text-white/20">{kupy.name[0]}</span>
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-10 pb-3">
              <span className="block truncate text-sm font-semibold text-white">{kupy.name}</span>
              <span className="block text-xs text-[#FFC000]">{owned.includes(kupy.id) ? "Owned" : "1000 Gold"}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function KupyDetail({
  kupy,
  owned,
  onClose,
  onBuy,
}: {
  kupy: { id: string; name: string; price: number; age?: number; heritage?: string; bio?: string };
  owned: boolean;
  onClose: () => void;
  onBuy: () => void;
}) {
  const details = kupyDetails(kupy);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-zinc-900 p-6 text-white" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} className="absolute top-4 right-4 text-white/60 hover:text-white">
          <X className="size-5" />
        </button>
        <div className="mb-4 flex size-20 items-center justify-center rounded-full bg-zinc-800 text-3xl font-bold text-white/30">
          {kupy.name[0]}
        </div>
        <h2 className="text-2xl font-bold">{kupy.name}</h2>
        <p className="mt-1 text-sm text-white/50">
          {kupy.age ? `${kupy.age} · ` : ""}{kupy.heritage ?? "Clone"} · 1000 Gold
        </p>
        <p className="mt-4 text-sm leading-relaxed text-white/80">{details.story}</p>
        <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <div><span className="text-white/40">Personality</span><p>{details.personality}</p></div>
          <div><span className="text-white/40">Voice</span><p>{details.voice}</p></div>
          <div><span className="text-white/40">Style</span><p>{details.style}</p></div>
          <div><span className="text-white/40">Interests</span><p>{details.interests}</p></div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-white/70">{details.extra}</p>
        <button
          type="button"
          onClick={onBuy}
          disabled={owned}
          className="mt-6 h-12 w-full rounded-lg bg-emerald-500 font-semibold disabled:opacity-50"
        >
          {owned ? "Owned" : "Charge up · 1000 Gold"}
        </button>
      </div>
    </div>
  );
}

function kupyDetails(kupy: { name: string; age?: number; heritage?: string; bio?: string }) {
  const age = kupy.age ?? 24;
  const heritage = kupy.heritage ?? "mixed";
  return {
    story: `${kupy.name} is a ${age}-year-old ${heritage} who grew up between cities and quiet weekends. They learned early that the right words can change a room, and they still use that. Most nights they stay up later than they should, half-listening to music and answering messages like they have nowhere else to be.`,
    personality: "Warm, teasing, a little guarded until you earn it. Laughs easily but remembers the small things.",
    voice: "Low and unhurried. Soft when the lights are off, sharper when they want something.",
    style: "Simple clothes, clean lines, nothing that tries too hard. Smells like clean skin and something faintly sweet.",
    interests: "Late conversations, good playlists, the way someone looks when they think no one is watching.",
    extra: `${kupy.bio ?? "They like the slow kind of attention."} They remember what you said last time. They notice when you go quiet. If you stay long enough, they start answering like they already know the rest of the sentence.`,
  };
}

const REAL_PEOPLE = [
  { id: "rp1", name: "Emma", price: 9.99 },
  { id: "rp2", name: "Liam", price: 8.99 },
  { id: "rp3", name: "Sofia", price: 9.99 },
  { id: "rp4", name: "Noah", price: 7.99 },
  { id: "rp5", name: "Mia", price: 9.99 },
  { id: "rp6", name: "Ethan", price: 8.49 },
];

const COMMUNITY_GENRES = [
  { name: "Romance", items: [{ id: "c1", name: "Luna", price: 2.99 }, { id: "c2", name: "Kai", price: 2.99 }, { id: "c3", name: "Rose", price: 3.49 }, { id: "c4", name: "Alex", price: 2.49 }] },
  { name: "Dominant", items: [{ id: "c5", name: "Victor", price: 3.99 }, { id: "c6", name: "Queen", price: 4.49 }, { id: "c7", name: "Rex", price: 3.99 }, { id: "c8", name: "Diva", price: 4.99 }] },
  { name: "Submissive", items: [{ id: "c9", name: "Puppy", price: 2.99 }, { id: "c10", name: "Kitten", price: 2.99 }, { id: "c11", name: "Angel", price: 3.49 }, { id: "c12", name: "Dove", price: 2.49 }] },
  { name: "Fantasy", items: [{ id: "c13", name: "Elf", price: 3.99 }, { id: "c14", name: "Vampire", price: 4.99 }, { id: "c15", name: "Witch", price: 3.99 }, { id: "c16", name: "Demon", price: 4.49 }] },
  { name: "Fitness", items: [{ id: "c17", name: "Coach", price: 3.49 }, { id: "c18", name: "Athlete", price: 3.99 }, { id: "c19", name: "Trainer", price: 3.49 }, { id: "c20", name: "Gym", price: 2.99 }] },
];

const featuredSlides = [
  { src: "/feed/feature-1.jpg", kicker: "featuredThisWeek" as const, name: "Montreal nights" },
  { src: "/feed/feature-2.jpg", kicker: "mostPopular" as const, name: "Gym crew" },
  { src: "/feed/feature-3.jpg", kicker: "featuredThisWeek" as const, name: "After dark" },
  { src: "/feed/feature-4.jpg", kicker: "mostPopular" as const, name: "New faces" },
];

function FeaturedCommunities({ onOpen }: { onOpen: (cult: Cult) => void }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const slide = featuredSlides[index] ?? featuredSlides[0];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % featuredSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [index]);

  function go(step: number) {
    setIndex((current) => (current + step + featuredSlides.length) % featuredSlides.length);
  }

  return (
    <div role="button" tabIndex={0} onClick={() => onOpen(cultFromName(slide.name, slide.src))} onKeyDown={(e) => { if (e.key === "Enter") onOpen(cultFromName(slide.name, slide.src)); }} className="relative mx-4 mt-8 h-64 cursor-pointer overflow-hidden rounded-3xl bg-black text-left">
      {featuredSlides.map((item, i) => (
        <img
          key={item.src}
          src={item.src}
          alt=""
          className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out"
          style={{ transform: `translateX(${(i - index) * 100}%)` }}
        />
      ))}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
      <div className="absolute right-5 bottom-10 left-5 text-white">
        <p className="text-sm font-medium text-white/80">{t(slide.kicker)}</p>
        <p className="text-2xl font-semibold">{slide.name}</p>
      </div>
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
        {featuredSlides.map((item, i) => (
          <span key={item.src} className={`size-1.5 rounded-full ${i === index ? "bg-white" : "bg-white/35"}`} />
        ))}
      </div>
      <button type="button" aria-label={t("back")} onClick={(e) => { e.stopPropagation(); go(-1); }} className="absolute top-1/2 left-3 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white">
        <ChevronLeft className="size-6" />
      </button>
      <button type="button" aria-label={t("back")} onClick={(e) => { e.stopPropagation(); go(1); }} className="absolute top-1/2 right-3 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white">
        <ChevronRight className="size-6" />
      </button>
    </div>
  );
}

function CommunityRow({ title, items, onOpen }: { title: string; items: { id: string; name: string }[]; onOpen: (cult: Cult) => void }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-14">
      {title ? <h2 className="px-5 text-base font-semibold">{title}</h2> : null}
      <div className="mt-3 flex items-start gap-3 overflow-x-auto px-5 py-16 [scrollbar-width:none]" onWheel={followPage}>
        {items.map((item, index) => (
          <CommunityCard key={item.id} item={item} index={index + title.length} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

const communityShots = ["/feed/reel-1.jpg", "/feed/reel-2.jpg", "/feed/feature-1.jpg", "/feed/feature-2.jpg", "/feed/feature-3.jpg", "/feed/feature-4.jpg"];
const communityAbout = [
  "A small room for late posts and slow replies.",
  "People who share photos, plans, and the group chat.",
  "New faces, old regulars, and whatever got posted today.",
  "Quiet enough to talk, busy enough that someone is always here.",
];

function followPage(event: { deltaY: number; preventDefault: () => void }) {
  const scroller = document.querySelector(".k-feed-scroll");
  if (!(scroller instanceof HTMLElement) || event.deltaY === 0) return;
  scroller.scrollTop += event.deltaY;
  event.preventDefault();
}

function CommunityCard({ item, index, onOpen }: { item: { id: string; name: string }; index: number; onOpen: (cult: Cult) => void }) {
  const cult = cultFrom(item, index);
  const names = ["Noah", "Aria", "Jules", "Maya", "Leo"].slice(0, 2 + (index % 4));
  const wait = useRef(0);
  const [open, setOpen] = useState(false);

  function enter() {
    window.clearTimeout(wait.current);
    wait.current = window.setTimeout(() => setOpen(true), 500);
  }

  function leave() {
    window.clearTimeout(wait.current);
    setOpen(false);
  }

  return (
    <div className="relative h-36 w-64 shrink-0">
      <button
        type="button"
        onClick={() => onOpen(cult)}
        className={`absolute top-1/2 left-0 z-0 w-64 -translate-y-1/2 text-left ${open ? "z-30" : ""}`}
        onMouseEnter={enter}
        onMouseLeave={leave}
      >
        <div className="relative h-36 overflow-hidden rounded-2xl">
          <img src={cult.image} alt="" className="size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
          <p className="absolute right-3 bottom-3 left-3 text-base font-semibold text-white">{item.name}</p>
        </div>
        <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
          <div className="overflow-hidden">
            <div className="px-1 pt-2">
              <p className="text-sm leading-snug">{cult.about}</p>
              <p className="mt-1 text-xs text-muted">{cult.members.toLocaleString()} people inside · {names.join(", ")}</p>
            </div>
          </div>
        </div>
      </button>
    </div>
  );
}

type Cult = { id: string; name: string; image: string; about: string; members: number };

function cultFrom(item: { id: string; name: string }, index: number): Cult {
  return {
    id: item.id,
    name: item.name,
    image: communityShots[index % communityShots.length] ?? communityShots[0],
    about: communityAbout[index % communityAbout.length] ?? communityAbout[0],
    members: 1200 + ((index * 173) % 48000),
  };
}

function cultFromName(name: string, image: string): Cult {
  const found = communityRows.flatMap((row) => row.items).find((item) => item.name === name);
  if (found) {
    const cult = cultFrom(found, name.length);
    return { ...cult, image };
  }
  return { id: name.toLowerCase().replace(/\s+/g, "-"), name, image, about: communityAbout[0], members: 2400 };
}

function CultPage({ cult, onBack }: { cult: Cult; onBack: () => void }) {
  const [joined, setJoined] = useState(false);
  const [sort, setSort] = useState<"hot" | "new" | "top">("hot");
  const [votes, setVotes] = useState<Record<string, 1 | -1 | 0>>({});
  const posts = cultPosts(cult);
  const shown = [...posts].sort((a, b) => {
    const score = (post: (typeof posts)[number]) => post.score + (votes[post.id] ?? 0);
    if (sort === "top") return score(b) - score(a);
    if (sort === "new") return a.hours - b.hours;
    return score(b) / (b.hours + 2) - score(a) / (a.hours + 2);
  });
  const slug = cult.name.toLowerCase().replace(/\s+/g, "");

  function vote(id: string, dir: 1 | -1) {
    setVotes((current) => ({ ...current, [id]: current[id] === dir ? 0 : dir }));
  }

  return (
    <section className="min-h-0 flex-1 overflow-y-auto bg-[#0e0e0e]">
      <div className="relative h-36 bg-black">
        <img src={cult.image} alt="" className="size-full object-cover" />
        <button type="button" onClick={onBack} className="absolute top-3 left-3 inline-flex size-10 items-center justify-center rounded-full bg-black/50 text-white">
          <ChevronLeft className="size-6" />
        </button>
      </div>
      <div className="mx-auto flex max-w-5xl gap-6 px-6 pb-16">
        <div className="min-w-0 flex-1">
          <div className="-mt-8 flex items-end gap-4">
            <img src={cult.image} alt="" className="size-20 shrink-0 rounded-full border-4 border-[#0e0e0e] object-cover" />
            <div className="mb-1 min-w-0 flex-1">
              <h1 className="truncate text-2xl font-bold">{cult.name}</h1>
              <p className="text-sm text-muted">c/{slug} · {(cult.members + (joined ? 1 : 0)).toLocaleString()} members</p>
            </div>
            <button type="button" onClick={() => setJoined((on) => !on)} className={`mb-2 h-9 shrink-0 rounded-full px-5 text-sm font-semibold ${joined ? "border border-line" : "bg-[#FFC000] text-black"}`}>
              {joined ? "Joined" : "Join"}
            </button>
          </div>
          <div className="mt-5 flex gap-5 border-b border-line">
            {(["hot", "new", "top"] as const).map((id) => (
              <button key={id} type="button" onClick={() => setSort(id)} className={`pb-2 text-sm capitalize ${sort === id ? "border-b-2 border-white font-semibold" : "text-muted"}`}>
                {id}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {shown.map((post) => {
              const mine = votes[post.id] ?? 0;
              const score = post.score + mine;
              return (
                <article key={post.id} className="flex gap-2 rounded-xl border border-line bg-[#161616] p-3">
                  <div className="flex w-10 shrink-0 flex-col items-center">
                    <button type="button" aria-label="Upvote" onClick={() => vote(post.id, 1)} className={mine === 1 ? "text-[#FFC000]" : "text-muted"}>
                      <ChevronUp className="size-6" />
                    </button>
                    <span className="text-xs font-semibold">{score}</span>
                    <button type="button" aria-label="Downvote" onClick={() => vote(post.id, -1)} className={mine === -1 ? "text-[#7c8cff]" : "text-muted"}>
                      <ChevronDown className="size-6" />
                    </button>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">c/{slug} · posted by {post.author} · {post.hours}h</p>
                    <h2 className="mt-1 text-base font-semibold">{post.title}</h2>
                    {post.body ? <p className="mt-1 text-sm text-white/80">{post.body}</p> : null}
                    {post.image ? <img src={post.image} alt="" className="mt-3 max-h-72 w-full rounded-lg object-cover" /> : null}
                    <p className="mt-3 text-xs text-muted">{post.comments} comments</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
        <aside className="mt-4 hidden w-72 shrink-0 md:block">
          <div className="overflow-hidden rounded-xl border border-line bg-[#161616]">
            <div className="h-10 bg-[#1f1f1f]" />
            <div className="p-4">
              <p className="text-sm font-semibold">About</p>
              <p className="mt-2 text-sm text-white/80">{cult.about}</p>
              <div className="mt-4 flex gap-6 text-sm">
                <div>
                  <p className="font-semibold">{(cult.members + (joined ? 1 : 0)).toLocaleString()}</p>
                  <p className="text-xs text-muted">Members</p>
                </div>
                <div>
                  <p className="font-semibold">{18 + (cult.name.length % 40)}</p>
                  <p className="text-xs text-muted">Online</p>
                </div>
              </div>
              <p className="mt-4 border-t border-line pt-3 text-xs text-muted">Created Oct 2026</p>
            </div>
          </div>
          <div className="mt-3 rounded-xl border border-line bg-[#161616] p-4">
            <p className="text-sm font-semibold">Rules</p>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-sm text-white/80">
              <li>Stay on topic.</li>
              <li>Be decent to people.</li>
              <li>No spam.</li>
            </ol>
          </div>
        </aside>
      </div>
    </section>
  );
}

function cultPosts(cult: Cult) {
  return [
    { id: `${cult.id}-1`, title: `What are you here for in ${cult.name}?`, body: "Drop a line. Keep it in the room.", author: "maya", score: 842, comments: 126, hours: 5, image: "" },
    { id: `${cult.id}-2`, title: "Tonight's post", body: cult.about, author: "noah", score: 410, comments: 38, hours: 2, image: cult.image },
    { id: `${cult.id}-3`, title: "Who else is still up", body: "Quiet hour. Say something.", author: "aria", score: 221, comments: 54, hours: 1, image: "" },
    { id: `${cult.id}-4`, title: `Best thing posted in ${cult.name} this week`, body: "", author: "jules", score: 1204, comments: 97, hours: 14, image: "" },
    { id: `${cult.id}-5`, title: "New here. Where do I start?", body: "Joined a minute ago.", author: "leo", score: 96, comments: 22, hours: 8, image: "" },
  ];
}

function PurchasesPage() {
  const { t } = useI18n();
  const library = useLibrary();
  const libraryItems = [
    { name: "Clone A", shots: ["/feed/reel-1.jpg", "/feed/feature-1.jpg"] },
    { name: "Clone B", shots: ["/feed/reel-2.jpg", "/feed/feature-2.jpg"] },
  ];
  const [section, setSection] = useState<"all" | "kupy" | "playlist">("all");
  const [picked, setPicked] = useState("saved");
  const [naming, setNaming] = useState(false);
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const kupies = libraryItems.filter((item) => item.name.toLowerCase().includes(query));
  const saved = library.boards.find((board) => board.id === "saved");
  const savedShots = (saved?.postIds ?? []).map((id) => library.posts[id]).filter(Boolean);
  const pickedBoard = library.boards.find((board) => board.id === picked) ?? saved;
  const boardShots = (pickedBoard?.postIds ?? []).map((id) => library.posts[id]).filter(Boolean);
  const pictures = section === "kupy" ? libraryItems.find((item) => item.name === picked)?.shots ?? [] : section === "playlist" ? boardShots.map((shot) => shot.url) : savedShots.map((shot) => shot.url);

  function addList() {
    const id = createBoard(draft);
    if (!id) return;
    setPicked(id);
    setSection("playlist");
    setDraft("");
    setNaming(false);
  }

  const tabs = ["all", "kupy", "playlist"] as const;

  return (
    <>
      <aside className="relative flex min-h-0 w-full shrink-0 flex-col overflow-hidden border-line bg-surface md:w-[28rem] md:border-r">
        <header className="px-4 pt-16">
          <label className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-muted">
            <Search className="size-4 shrink-0" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("search")}
              className="h-full w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
            />
          </label>
          <div className="mt-3 flex items-center">
            <div className="relative min-w-0 flex-1">
              <div className="grid h-9 grid-cols-3">
                {tabs.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSection(id)}
                    className={`text-center text-[15px] whitespace-nowrap ${section === id ? "font-semibold" : "font-medium text-muted"}`}
                  >
                    {id === "all" ? t("recent") : id === "kupy" ? "Clones" : "Playlists"}
                  </button>
                ))}
              </div>
              <span
                className="absolute bottom-0 h-0.5 w-8 -translate-x-1/2 rounded-full bg-ink transition-[left] duration-150 ease-out"
                style={{ left: section === "all" ? "16.666%" : section === "kupy" ? "50%" : "83.333%" }}
              />
            </div>
            <button
              type="button"
              aria-label="New playlist"
              onClick={() => {
                setSection("playlist");
                setNaming(true);
              }}
              className="inline-flex size-9 shrink-0 items-center justify-center"
            >
              <Plus className="size-5" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {section === "kupy" ? (
            kupies.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-muted">{t("nothingToSee")}</p>
            ) : (
              kupies.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setPicked(item.name)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left ${picked === item.name ? "bg-canvas" : "bg-surface"}`}
                >
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent/10 text-lg font-semibold text-accent">
                    {item.name[0]}
                  </div>
                  <span className="min-w-0 flex-1">
                    <span className={`truncate text-base ${picked === item.name ? "font-semibold" : "font-medium"}`}>{item.name}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted">{item.shots.length} items</span>
                  </span>
                </button>
              ))
            )
          ) : section === "playlist" ? (
            <>
              {naming ? (
                <div className="px-4 py-3">
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") addList();
                    }}
                    placeholder={t("name")}
                    className="h-11 w-full rounded-full bg-canvas px-4 text-sm outline-none"
                  />
                </div>
              ) : null}
              {library.boards.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPicked(item.id)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left ${picked === item.id ? "bg-canvas" : "bg-surface"}`}
                >
                  <Bookmark className="size-6 shrink-0 text-muted" />
                  <span className={`truncate text-base ${picked === item.id ? "font-semibold" : "font-medium"}`}>{item.name}</span>
                </button>
              ))}
            </>
          ) : pictures.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">{t("nothingToSee")}</p>
          ) : null}
        </div>
      </aside>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {pictures.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-muted">{t("nothingToSee")}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {pictures.map((src) => (
              <button key={src} type="button" onClick={() => openMedia(src)} className="overflow-hidden rounded-2xl">
                <img src={src} alt="" className="aspect-[3/4] w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

type HomeTab = "foryou" | "clips" | "movies" | "live";

const liveRooms = [
  "City Lights", "Late Kitchen", "Desk Setup", "Rooftop Set", "Game Night", "Morning Stretch",
  "Vinyl Hour", "Study Room", "Street Sketch", "Coffee Talk", "Night Drive", "Garden Tour",
  "Drum Practice", "Book Club", "Travel Desk", "Photo Walk", "Chess Table", "Bake Along",
  "Language Lab", "Skate Park", "Piano Room", "Market Run", "Film Club", "Workshop",
  "Sunrise Yoga", "Arcade", "Trail Cam", "Harbor Watch", "Studio Q&A", "Map Room",
  "Recipe Test", "Open Mic", "Bike Shop", "Gallery Hour", "Weather Desk", "Lounge",
].map((title, i) => ({
  title,
  host: ["Maya", "Jordan", "Ava", "Leo", "Noah", "Priya", "Owen", "Jules"][i % 8],
  viewers: 180 + ((i * 137) % 2400),
  rating: `${3 + ((i * 3) % 2)}.${1 + ((i * 5) % 9)}`,
  hue: [210, 28, 150, 265, 190, 40, 330, 95][i % 8],
}));

const movieCards = [
  "Weekend in Lisbon", "The Long Table", "North Line", "Paper Boats", "After Practice",
  "Kitchen Notes", "Station Eleven", "Open Water", "Second Set", "Blue Hour",
  "Market Day", "The Quiet Car", "Hill Repeat", "Studio Notes", "Late Checkout",
  "Field Recording", "Sunday Route", "Glass Room", "First Snow", "Harbor Lights",
  "Night Class", "Side Street", "The Last Reel", "Open Kitchen",
].map((title, i) => {
  const tenth = 1 + ((i * 7) % 9);
  const millions = i % 5 === 0;
  const whole = millions ? 1 + (i % 8) : 2 + ((i * 13) % 860);
  return {
    title,
    creator: ["Maya Chen", "Jordan Hale", "Ava Rossi", "Leo Park", "Noah Brooks", "Priya Shah"][i % 6],
    views: millions ? `${whole}.${tenth}M` : `${whole}.${tenth}k`,
    rating: `${3 + ((i * 3) % 2)}.${1 + ((i * 5) % 9)}`,
    length: `${7 + (i % 9)}:${String((i * 7) % 60).padStart(2, "0")}`,
    hue: [200, 18, 145, 262, 35, 320][i % 6],
  };
});

const clipCards = [
  { user: "Maya Chen", handle: "maya", caption: "One loop around the block before the city wakes up.", likes: 1284, comments: 86, hue: 18 },
  { user: "Jordan Hale", handle: "jordan", caption: "Trying the chorus one more time. Almost there.", likes: 2401, comments: 154, hue: 210 },
  { user: "Ava Rossi", handle: "ava", caption: "Thirty-second pasta. Garlic, chili, done.", likes: 980, comments: 41, hue: 32 },
  { user: "Leo Park", handle: "leo", caption: "Desk tour, but only the stuff I actually use.", likes: 1670, comments: 93, hue: 265 },
  { user: "Noah Brooks", handle: "noah", caption: "Golden hour on the bridge. No filter.", likes: 3210, comments: 210, hue: 150 },
  { user: "Priya Shah", handle: "priya", caption: "Three stretches I do between calls.", likes: 754, comments: 28, hue: 330 },
  { user: "Owen Blake", handle: "owen", caption: "Sketching the corner store before it closes.", likes: 1102, comments: 64, hue: 95 },
  { user: "Jules Marin", handle: "jules", caption: "Record shop find of the week.", likes: 1890, comments: 77, hue: 200 },
];

type ChatSample = { them: string; me: string };
type KnowHow = { topic: string; detail: string };

type CloneVoice = {
  from: string;
  background: string;
  is: string[];
  isNot: string[];
  humor: string[];
  likes: string;
  hates: string;
  emojis: string;
  emojiWhen: string;
  slang: string;
  typing: string;
  swears: boolean;
  swearWords: string;
  laugh: string;
  replySpeed: string;
  whenIgnored: string;
  howArgue: string;
  job: string;
  habits: string;
  hobbies: string;
  music: string;
  food: string;
  offLimits: string;
  traits: string[];
  knowledge: KnowHow[];
  dirtyTalk: "straight" | "warmup";
  languages: string[];
  samples: ChatSample[];
};

type MadeKupy = {
  id: string;
  name: string;
  age: number;
  gender: "man" | "woman";
  adult: boolean;
  isPublic: boolean;
  image: string;
  voice?: CloneVoice;
};

function emptyVoice(): CloneVoice {
  return {
    from: "",
    background: "",
    is: ["", "", "", "", ""],
    isNot: ["", "", "", "", ""],
    humor: [],
    likes: "",
    hates: "",
    emojis: "",
    emojiWhen: "",
    slang: "",
    typing: "casual",
    swears: false,
    swearWords: "",
    laugh: "lol",
    replySpeed: "normal",
    whenIgnored: "",
    howArgue: "",
    job: "",
    habits: "",
    hobbies: "",
    music: "",
    food: "",
    offLimits: "",
    traits: [],
    knowledge: [],
    dirtyTalk: "warmup",
    languages: ["English"],
    samples: [{ them: "", me: "" }],
  };
}

function fillVoice(raw?: Partial<CloneVoice>): CloneVoice {
  const base = emptyVoice();
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    is: [...(raw.is ?? []), "", "", "", "", ""].slice(0, 5),
    isNot: [...(raw.isNot ?? []), "", "", "", "", ""].slice(0, 5),
    humor: raw.humor ?? [],
    traits: raw.traits ?? [],
    languages: raw.languages?.length ? raw.languages : ["English"],
    knowledge: (raw.knowledge ?? []).slice(0, 8),
    samples: raw.samples?.length ? raw.samples.slice(0, 10) : [{ them: "", me: "" }],
    dirtyTalk: raw.dirtyTalk === "straight" ? "straight" : "warmup",
    swears: Boolean(raw.swears),
  };
}

const MADE_KEY = "kupidz-made-kupies";
let madeKupies: MadeKupy[] = [];
let openKupyId: string | null = null;
let kupySection = "featured";
let dashTab = 0;
let madeVersion = 0;
const madeListeners = new Set<() => void>();

function readMade() {
  try {
    const raw = localStorage.getItem(MADE_KEY);
    const parsed = raw ? (JSON.parse(raw) as MadeKupy[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function emitMade() {
  madeVersion += 1;
  madeListeners.forEach((fn) => fn());
}

function useMadeState() {
  const version = useSyncExternalStore(
    (fn) => {
      madeListeners.add(fn);
      return () => madeListeners.delete(fn);
    },
    () => madeVersion,
    () => 0,
  );
  useEffect(() => {
    madeKupies = readMade();
    emitMade();
  }, []);
  return version;
}

function useMadeKupies() {
  useMadeState();
  return madeKupies;
}

let catalogKupy: MadeKupy | null = null;

function useOpenKupy() {
  useMadeState();
  const made = madeKupies.find((item) => item.id === openKupyId);
  if (made) return made;
  return catalogKupy && catalogKupy.id === openKupyId ? catalogKupy : null;
}

function useKupySection() {
  useMadeState();
  return kupySection;
}

function useDashTab() {
  useMadeState();
  return dashTab;
}

function setKupySection(section: string) {
  kupySection = section;
  emitMade();
}

function setDashTab(index: number) {
  dashTab = index;
  emitMade();
}

let profileTab = 0;

function useProfileTab() {
  useMadeState();
  return profileTab;
}

function setProfileTab(index: number) {
  profileTab = index;
  emitMade();
}

function openListedKupy(item: { id: string; name: string; age?: number }) {
  const existing = kupyThreads.find((thread) => thread.id === `thread-shop-${item.id}` || thread.id === `thread-${item.id}`);
  if (existing) focusKupyThread(existing.id);
  else openCatalogKupy(item);
}

function openOwnedKupy(kupy: { id: string }) {
  const existing = kupyThreads.find((thread) => thread.id === `thread-${kupy.id}`);
  if (existing) focusKupyThread(existing.id);
  else openMadeKupy(kupy.id);
  useMessenger.getState().setNav("kupy");
}

function openThreadProfile(thread: KupyThread) {
  const kupyId = thread.id.slice("thread-".length);
  if (madeKupies.some((item) => item.id === kupyId)) {
    openMadeKupy(kupyId);
    return;
  }
  catalogKupy = {
    id: kupyId,
    name: thread.name,
    age: thread.age,
    gender: thread.gender === "man" ? "man" : "woman",
    adult: true,
    isPublic: true,
    image: thread.image,
  };
  openKupyId = kupyId;
  profileTab = 0;
  kupySection = "open";
  emitMade();
}

function openMadeKupy(id: string) {
  openKupyId = id;
  profileTab = 0;
  kupySection = "open";
  emitMade();
}

function openCatalogKupy(item: { id: string; name: string; age?: number }) {
  catalogKupy = {
    id: `shop-${item.id}`,
    name: item.name,
    age: item.age ?? 24,
    gender: "woman",
    adult: true,
    isPublic: true,
    image: "",
  };
  openKupyId = catalogKupy.id;
  profileTab = 0;
  kupySection = "open";
  emitMade();
}

let kupsBalance = 0;
const kupsListeners = new Set<() => void>();

function emitKups() {
  kupsListeners.forEach((fn) => fn());
}

function addKups(amount: number) {
  kupsBalance += amount;
  emitKups();
}

function spendKups(amount: number) {
  if (kupsBalance < amount) return false;
  kupsBalance -= amount;
  emitKups();
  return true;
}

function useKups() {
  return useSyncExternalStore(
    (fn) => {
      kupsListeners.add(fn);
      return () => kupsListeners.delete(fn);
    },
    () => kupsBalance,
    () => 0,
  );
}

const charges: Record<string, number> = {};
const chargeListeners = new Set<() => void>();
let chargeVersion = 0;
let kupyCall: null | "audio" | "video" = null;
let chargeNote = "";

function chargeKey(id: string) {
  return id.startsWith("thread-") ? id.slice("thread-".length) : id;
}

function emitCharge() {
  chargeVersion += 1;
  chargeListeners.forEach((fn) => fn());
}

function useChargeVersion() {
  return useSyncExternalStore(
    (fn) => {
      chargeListeners.add(fn);
      return () => chargeListeners.delete(fn);
    },
    () => chargeVersion,
    () => 0,
  );
}

function useCharge(id: string) {
  useChargeVersion();
  const value = charges[chargeKey(id)];
  return value == null ? null : value;
}

function useKupyCall() {
  useChargeVersion();
  return kupyCall;
}

function useChargeNote() {
  useChargeVersion();
  return chargeNote;
}

function setKupyCall(next: null | "audio" | "video") {
  kupyCall = next;
  emitCharge();
}

function buyCharge(id: string) {
  if (!spendKups(1000)) return false;
  charges[chargeKey(id)] = 100;
  chargeNote = "";
  emitCharge();
  return true;
}

function drainCharge(id: string, amount: number) {
  const key = chargeKey(id);
  const left = charges[key];
  if (left == null || left < amount) return false;
  charges[key] = Math.max(0, Math.round((left - amount) * 10) / 10);
  emitCharge();
  return true;
}

function startKupyCall(kind: "audio" | "video", id: string) {
  if ((charges[chargeKey(id)] ?? 0) <= 0) {
    chargeNote = "Buy a charge to use calls.";
    emitCharge();
    return;
  }
  chargeNote = "";
  kupyCall = kind;
  emitCharge();
}

type KupyLine = { id: string; mine: boolean; text: string; at: number; seen?: boolean; media?: { kind: "image" | "video"; url: string } };
type KupyThread = { id: string; name: string; image: string; age: number; gender: string; typing: boolean; updated: number; unread?: boolean; lines: KupyLine[] };

function ago(at: number) {
  const mins = Math.max(0, Math.floor((Date.now() - at) / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
let kupyThreads: KupyThread[] = [];
let activeThreadId: string | null = null;
let threadVersion = 0;
const threadListeners = new Set<() => void>();

function emitThreads() {
  threadVersion += 1;
  threadListeners.forEach((fn) => fn());
}

function useThreadVersion() {
  return useSyncExternalStore(
    (fn) => {
      threadListeners.add(fn);
      return () => threadListeners.delete(fn);
    },
    () => threadVersion,
    () => 0,
  );
}

function useKupyThreads() {
  useThreadVersion();
  return kupyThreads;
}

function useActiveThreadId() {
  useThreadVersion();
  return activeThreadId;
}

function useActiveThread() {
  useThreadVersion();
  return kupyThreads.find((thread) => thread.id === activeThreadId) ?? null;
}

function openKupyThread(kupy: { id: string; name: string; image: string; age?: number; gender?: string }) {
  const id = `thread-${kupy.id}`;
  if (!kupyThreads.some((thread) => thread.id === id)) {
    kupyThreads = [...kupyThreads, { id, name: kupy.name, image: kupy.image, age: kupy.age ?? 24, gender: kupy.gender ?? "woman", typing: false, updated: Date.now(), lines: [] }];
  }
  activeThreadId = id;
  kupySection = "chat";
  emitThreads();
  emitMade();
}

function focusKupyThread(id: string) {
  activeThreadId = id;
  kupySection = "chat";
  const thread = kupyThreads.find((item) => item.id === id);
  if (thread) thread.unread = false;
  emitThreads();
  emitMade();
}

function sendKupyLine(text: string, media?: { kind: "image" | "video"; url: string }) {
  const clean = text.trim();
  const thread = kupyThreads.find((item) => item.id === activeThreadId);
  if (!thread || thread.typing || (!clean && !media)) return;
  const threadId = thread.id;
  thread.lines = [...thread.lines, { id: `${Date.now()}`, mine: true, text: clean, at: Date.now(), seen: false, media }];
  thread.typing = true;
  thread.updated = Date.now();
  emitThreads();
  window.setTimeout(() => {
    const current = kupyThreads.find((item) => item.id === threadId);
    if (!current) return;
    current.lines = current.lines.map((line) => (line.mine ? { ...line, seen: true } : line));
    emitThreads();
  }, 700);
  const history = thread.lines.slice(-16).map((line) => ({
    role: line.mine ? "user" : "assistant",
    content: line.text || (line.media?.kind === "video" ? "sent a video" : line.media ? "sent a photo" : ""),
  }));
  const kupyId = thread.id.startsWith("thread-") ? thread.id.slice("thread-".length) : "";
  const made = madeKupies.find((item) => item.id === kupyId);
  const waitFor = replyWait(made?.voice?.replySpeed);
  const startedAt = Date.now();
  void fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: history,
      persona: {
        name: thread.name,
        age: thread.age,
        gender: thread.gender,
        adult: made?.adult ?? false,
        voice: made?.voice,
      },
    }),
  })
    .then(async (res) => {
      const data = res.ok ? ((await res.json()) as { text?: string }) : null;
      const reply = data?.text?.trim() || "hold on, say that again";
      const left = waitFor - (Date.now() - startedAt);
      if (left > 0) await new Promise((resolve) => window.setTimeout(resolve, left));
      const current = kupyThreads.find((item) => item.id === threadId);
      if (!current) return;
      current.lines = [...current.lines, { id: `${Date.now()}-r`, mine: false, text: reply, at: Date.now() }];
      current.typing = false;
      current.unread = !(activeThreadId === threadId && kupySection === "chat");
      current.updated = Date.now();
      emitThreads();
    })
    .catch(() => {
      const current = kupyThreads.find((item) => item.id === threadId);
      if (!current) return;
      current.lines = [...current.lines, { id: `${Date.now()}-r`, mine: false, text: "my signal just died, text me again", at: Date.now() }];
      current.typing = false;
      current.unread = !(activeThreadId === threadId && kupySection === "chat");
      current.updated = Date.now();
      emitThreads();
    });
}

function replyWait(speed?: string) {
  if (speed === "instant") return 400;
  if (speed === "fast") return 1200;
  if (speed === "slow") return 4800;
  return 2400;
}

function addMadeKupy(kupy: MadeKupy) {
  madeKupies = [kupy, ...madeKupies];
  localStorage.setItem(MADE_KEY, JSON.stringify(madeKupies));
  emitMade();
}

function updateMadeKupy(kupy: MadeKupy) {
  madeKupies = madeKupies.map((item) => (item.id === kupy.id ? kupy : item));
  localStorage.setItem(MADE_KEY, JSON.stringify(madeKupies));
  const thread = kupyThreads.find((item) => item.id === `thread-${kupy.id}`);
  if (thread) {
    thread.name = kupy.name;
    thread.image = kupy.image;
    thread.age = kupy.age;
    thread.gender = kupy.gender;
    emitThreads();
  }
  emitMade();
}

function TopBar({ nav, genderPref, toggleGender, homeTab, setHomeTab }: { nav: string; genderPref: ("female" | "male" | "trans")[]; toggleGender: (g: "female" | "male" | "trans") => void; homeTab: HomeTab; setHomeTab: (tab: HomeTab) => void }) {
  const tabs: Record<string, string[]> = {
    notes: ["All", "Likes", "Follows", "Comments"],
    communities: ["Featured", "My Cults"],
    kupy: ["Featured", "Officials", "Top"],
    account: ["Clones", "Likes", "Saved", "Stats"],
  };
  const homeTabs: { id: HomeTab; label: string }[] = [
    { id: "foryou", label: "For You" },
    { id: "clips", label: "Clips" },
    { id: "movies", label: "Movies" },
    { id: "live", label: "LiveCams" },
  ];
  const chatThread = useActiveThread();
  const section = useKupySection();
  const profile = useProfileTab();
  const dash = useDashTab();
  const setNav = useMessenger((s) => s.setNav);
  const setViewing = useMessenger((s) => s.setViewing);
  const currentTabs = tabs[nav] || [];
  const [activeTab, setActiveTab] = useState(0);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const made = useMadeKupies();
  const shownTabs =
    nav === "home"
      ? homeTabs.map((tab) => ({ id: tab.id, label: tab.label }))
      : nav === "kupy" && section === "open"
        ? [
            { id: "0", label: "Tab One" },
            { id: "1", label: "Tab Two" },
            { id: "2", label: "Tab Three" },
            { id: "3", label: "Tab Four" },
          ]
        : nav === "kupy"
          ? [
              { id: "featured", label: "Featured" },
              { id: "real", label: "Officials" },
              { id: "top", label: "Top" },
            ]
        : nav === "dashboard"
          ? [
              { id: "0", label: "Clones" },
              { id: "1", label: "Penis" },
              { id: "2", label: "Analytics" },
              { id: "3", label: "Revenue" },
            ]
          : currentTabs.map((label, i) => ({ id: String(i), label }));
  const activeId = nav === "home" ? homeTab : nav === "kupy" ? (section === "chat" ? "" : section === "open" ? String(profile) : section) : nav === "dashboard" ? String(dash) : String(activeTab);
  const pickTab = (id: string) => {
    if (nav === "home") setHomeTab(id as HomeTab);
    else if (nav === "kupy" && section === "open") setProfileTab(Number(id));
    else if (nav === "kupy") setKupySection(id);
    else if (nav === "dashboard") setDashTab(Number(id));
    else if (nav === "notes") {
      setActiveTab(Number(id));
      setNoteFilter((["all", "likes", "follows", "comments"][Number(id)] ?? "all") as NoteFilter);
    } else setActiveTab(Number(id));
  };
  const [kupsOpen, setKupsOpen] = useState(false);
  const [people, setPeople] = useState<PersonHit[]>([]);
  const kups = useKups();
  const query = search.trim().toLowerCase();
  const kupyHits = query
    ? [
        ...made
          .filter((item) => item.name.toLowerCase().includes(query))
          .map((item) => ({ kind: "made" as const, id: item.id, name: item.name, image: item.image, age: item.age })),
        ...SAMPLE_KUPIES.filter((item) => item.name.toLowerCase().includes(query)).map((item) => ({
          kind: "shop" as const,
          id: item.id,
          name: item.name,
          image: "",
          age: item.age,
        })),
      ]
    : [];

  useEffect(() => {
    if (!query) {
      setPeople([]);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      void searchPeople({ data: { q: query } })
        .then((rows) => {
          if (alive) setPeople(rows);
        })
        .catch(() => {
          if (alive) setPeople([]);
        });
    }, 180);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    setActiveTab(0);
    if (nav === "notes") setNoteFilter("all");
    if (nav === "dashboard") setDashTab(0);
    if (nav !== "kupy" && (openKupyId || kupySection === "open")) {
      openKupyId = null;
      catalogKupy = null;
      kupySection = "featured";
      emitMade();
    }
  }, [nav]);

  function openHit(hit: (typeof kupyHits)[number]) {
    if (hit.kind === "made") openMadeKupy(hit.id);
    else openCatalogKupy(hit);
    setNav("kupy");
    setSearch("");
    setSearchOpen(false);
  }

  function openAccount(person: PersonHit) {
    setViewing(person.username, person.id);
    setNav("account");
    setSearch("");
    setSearchOpen(false);
  }

  return (
    <>
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 h-36"
        style={{ background: "linear-gradient(to bottom, var(--color-surface) 0%, var(--color-surface) 46%, color-mix(in srgb, var(--color-surface) 82%, transparent) 58%, color-mix(in srgb, var(--color-surface) 60%, transparent) 70%, color-mix(in srgb, var(--color-surface) 38%, transparent) 80%, color-mix(in srgb, var(--color-surface) 18%, transparent) 90%, transparent 100%)" }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
        <div className="flex h-16 items-center gap-4 px-4">
          <div className="relative flex min-w-0 flex-1 items-center">
            <div className="pointer-events-auto relative flex min-w-0 flex-1 items-center">
              {nav === "kupy" && section === "chat" && chatThread ? (
                <div className="flex min-w-0 items-center gap-3">
                  <button type="button" onClick={() => openThreadProfile(chatThread)} className="flex min-w-0 items-center gap-3 text-left">
                    {chatThread.image ? <img src={chatThread.image} alt="" className="size-10 rounded-full object-cover" /> : <span className="inline-flex size-10 items-center justify-center rounded-full bg-[#F5C518]"><Heart className="size-4 fill-white" /></span>}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{chatThread.name}</span>
                      <span className={`block truncate text-xs ${kupyPresence(chatThread.name).online ? "text-emerald-400" : "text-muted"}`}>{kupyPresence(chatThread.name).label}</span>
                    </span>
                  </button>
                  <button type="button" aria-label="Voice call" onClick={() => startKupyCall("audio", chatThread.id)} className="inline-flex size-10 items-center justify-center rounded-full border border-line bg-surface">
                    <Phone className="size-5" />
                  </button>
                  <button type="button" aria-label="Video call" onClick={() => startKupyCall("video", chatThread.id)} className="inline-flex size-10 items-center justify-center rounded-full border border-line bg-surface">
                    <Video className="size-5" />
                  </button>
                </div>
              ) : (
                <SlidingTabs tabs={shownTabs} active={activeId} pageKey={nav === "kupy" ? `${nav}-${section}` : nav} onPick={pickTab} />
              )}
              {nav === "communities" ? <button type="button" className="pointer-events-auto text-lg text-muted">+</button> : null}
            </div>
          </div>
          <div className="pointer-events-auto flex shrink-0 items-center gap-3">
            <button type="button" onClick={() => setKupsOpen(true)} className="flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm transition hover:border-white/40 hover:bg-white/10">
              <img src="/gold.png" alt="" className="size-5 object-contain" />
              <span>{kups.toLocaleString()}</span>
            </button>
            <div className="relative">
              <div className="flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3">
                <Search className="size-4 text-muted" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSearchOpen(true);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => setSearchOpen(false)}
                  placeholder="Search"
                  className="w-[20.25rem] bg-transparent text-sm outline-none"
                />
              </div>
              {searchOpen && query ? (
                <div className="absolute top-12 right-0 z-30 max-h-80 w-full overflow-y-auto rounded-2xl border border-line bg-[#141414] py-2 shadow-lg">
                  {people.length === 0 && kupyHits.length === 0 ? <p className="px-4 py-3 text-sm text-muted">Nothing matches</p> : null}
                  {people.length ? <p className="px-4 pt-2 pb-1 text-xs font-semibold text-muted">Accounts</p> : null}
                  {people.map((person) => (
                    <button key={person.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => openAccount(person)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5">
                      <img src={person.image || "/default-avatar.png"} alt="" className="size-9 rounded-full object-cover" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{person.displayName}</span>
                        <span className="block truncate text-xs text-muted">@{person.username}</span>
                      </span>
                    </button>
                  ))}
                  {kupyHits.length ? <p className="px-4 pt-2 pb-1 text-xs font-semibold text-muted">Clones</p> : null}
                  {kupyHits.map((item) => (
                    <button key={`${item.kind}-${item.id}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => openHit(item)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5">
                      {item.image ? <img src={item.image} alt="" className="size-9 rounded-full object-cover" /> : <span className="inline-flex size-9 items-center justify-center rounded-full bg-[#F5C518]"><Heart className="size-4 fill-white" /></span>}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{item.name}</span>
                        <span className="block text-xs text-muted">Clone</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="flex h-10 items-center gap-1 rounded-full border border-line bg-surface px-1.5">
              {(["female", "male"] as const).map((g) => (
                <button key={g} type="button" onClick={() => toggleGender(g)} className="flex h-9 w-7 items-center justify-center">
                  <GenderIcon type={g} active={genderPref.includes(g)} size={22} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {kupsOpen ? <GetKupsModal onClose={() => setKupsOpen(false)} onBuy={addKups} /> : null}
    </>
  );
}

const KUP_PACKS = [
  { kups: 500, base: 500, bonus: 0, price: 4.99 },
  { kups: 2500, base: 2000, bonus: 500, price: 19.99 },
  { kups: 7500, base: 5000, bonus: 2500, price: 49.99 },
  { kups: 16000, base: 10000, bonus: 6000, price: 99.99 },
];

function CardMarks() {
  return (
    <span className="flex items-center gap-1">
      <span className="inline-flex h-5 w-8 items-center justify-center rounded-[3px] bg-[#1a1f71] text-[9px] font-black italic tracking-tight text-white">VISA</span>
      <span className="relative inline-flex h-5 w-8 items-center justify-center">
        <span className="absolute left-1 size-3.5 rounded-full bg-[#eb001b]" />
        <span className="absolute right-1 size-3.5 rounded-full bg-[#f79e1b] opacity-90" />
      </span>
      <span className="inline-flex h-5 w-8 items-center justify-center rounded-[3px] bg-[#f76b1c] text-[7px] font-bold text-white">DISC</span>
      <span className="inline-flex h-5 w-8 items-center justify-center rounded-[3px] bg-white text-[8px] font-black tracking-tight">
        <span className="text-[#0e4c96]">J</span><span className="text-[#e10600]">C</span><span className="text-[#00a650]">B</span>
      </span>
    </span>
  );
}

function CryptoMarks() {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#f7931a] text-[11px] font-bold text-white">₿</span>
      <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#627eea] text-[10px] font-bold text-white">◆</span>
      <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#26a17b] text-[8px] font-bold text-white">₮</span>
      <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#2775ca] text-[7px] font-bold text-white">USDC</span>
    </span>
  );
}

const PREMIUM_PLANS = [
  {
    id: "plus" as const,
    name: "Plus",
    price: "9.99",
    cta: "Get Plus",
    intro: "Our introductory plan:",
    sections: [
      { title: "Benefits", items: ["Fewer ads", "Premium checkmark", "Priority support", "Longer messages", "Edit your profile", "Saved collections", "Higher quality images", "Create longer posts"] },
    ],
  },
  {
    id: "max" as const,
    name: "Premium",
    price: "19.99",
    popular: true,
    cta: "Get Premium",
    intro: "Everything in Plus, and:",
    sections: [
      { title: "Benefits", items: ["Ad-free", "Preferred username", "Higher reply priority"] },
      { title: "AI Benefits", items: ["4x usage compared to Plus", "Image and video generation", "Voice and video calls"] },
    ],
  },
];

function PremiumModal({ onClose, onPick }: { onClose: () => void; onPick: (plan: "plus" | "max") => void }) {
  const [method, setMethod] = useState("card");
  const [shown, setShown] = useState(false);
  const closing = useRef(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setShown(false);
    window.setTimeout(onClose, 200);
  };
  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/45 p-8 backdrop-blur-md transition-opacity duration-200 ease-out ${shown ? "opacity-100" : "opacity-0"}`} onClick={close}>
      <div className={`relative flex max-h-[820px] w-full max-w-5xl flex-col overflow-hidden transition duration-200 ease-out ${shown ? "scale-100 opacity-100" : "scale-[0.98] opacity-0"}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Close" onClick={close} className="absolute top-0 right-0 text-white/50 hover:text-white">
          <X className="size-5" />
        </button>
        <h2 className="text-center text-3xl font-semibold tracking-[0.18em] text-[#f3ead2]">SELECT</h2>
        <p className="mt-5 flex items-center justify-center gap-3 text-xs font-semibold tracking-[0.16em] text-white">
          <span className="text-[#FFC000]">STEP 1</span>
          <span>SELECT PURCHASE METHOD</span>
        </p>
        <div className="relative mt-3 grid grid-cols-2 border-b border-white/15">
          <span className="pointer-events-none absolute bottom-0 h-0.5 w-1/2 bg-[#FFC000] transition-transform duration-300 ease-out" style={{ transform: method === "crypto" ? "translateX(100%)" : "translateX(0)" }} />
          <button type="button" onClick={() => setMethod("card")} className="flex flex-col items-center gap-2 py-3">
            <span className="text-base font-semibold text-white">Credit / debit card</span>
            <CardMarks />
          </button>
          <button type="button" onClick={() => setMethod("crypto")} className="flex flex-col items-center gap-2 py-3">
            <span className="text-base font-semibold text-white">Crypto</span>
            <CryptoMarks />
          </button>
        </div>
        <p className="mt-5 flex items-center justify-center gap-3 text-xs font-semibold tracking-[0.16em] text-white">
          <span className="text-[#FFC000]">STEP 2</span>
          <span>SELECT PLAN</span>
        </p>
        <div className="mx-auto mt-3 grid w-full max-w-3xl grid-cols-2 gap-3">
          {PREMIUM_PLANS.map((plan) => (
            <div key={plan.id} className="flex h-[26rem] flex-col overflow-hidden rounded-3xl border border-white/15 px-5 py-4 text-left">
              <div className="flex items-center justify-between gap-3">
                <span className="text-base font-semibold text-white">{plan.name}</span>
                {plan.popular ? <span className="rounded-full border border-[#FFC000]/50 px-2.5 py-0.5 text-[11px] font-medium text-[#FFC000]">Most popular</span> : null}
              </div>
              <p className="mt-3 text-4xl font-semibold tracking-tight text-white">
                ${plan.price}
                <span className="ml-1 text-base font-normal text-white/45">/month</span>
              </p>
              <button type="button" onClick={() => { onPick(plan.id); close(); }} className="mt-4 w-full rounded-full border border-white/25 py-2.5 text-sm font-semibold text-white hover:border-white/50 hover:bg-white/5">
                {plan.cta}
              </button>
              <p className="mt-5 text-sm text-white/55">{plan.intro}</p>
              <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
                {plan.sections.map((section) => (
                  <div key={section.title} className="mb-4">
                    <p className="text-sm text-white/70">{section.title}</p>
                    <div className="mt-2 border-t border-white/15" />
                    <ul className="mt-3 space-y-2.5">
                      {section.items.map((item) => (
                        <li key={item} className="text-sm text-white">{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-[11px] text-white/45">By selecting a plan, you agree to the Terms of Service and Refund Policy. Applicable taxes calculated at checkout.</p>
      </div>
    </div>
  );
}

function GetKupsModal({ onClose, onBuy }: { onClose: () => void; onBuy: (amount: number) => void }) {
  const [method, setMethod] = useState("card");
  const [shown, setShown] = useState(false);
  const closing = useRef(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setShown(false);
    window.setTimeout(onClose, 200);
  };
  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/45 p-8 backdrop-blur-md transition-opacity duration-200 ease-out ${shown ? "opacity-100" : "opacity-0"}`} onClick={close}>
      <div className={`relative flex max-h-[820px] w-full max-w-5xl flex-col overflow-hidden transition duration-200 ease-out ${shown ? "scale-100 opacity-100" : "scale-[0.98] opacity-0"}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Close" onClick={close} className="absolute top-0 right-0 text-white/50 hover:text-white">
          <X className="size-5" />
        </button>
        <h2 className="text-center text-3xl font-semibold tracking-[0.18em] text-[#f3ead2]">SELECT</h2>
        <p className="mt-5 flex items-center justify-center gap-3 text-xs font-semibold tracking-[0.16em] text-white">
          <span className="text-[#FFC000]">STEP 1</span>
          <span>SELECT PURCHASE METHOD</span>
        </p>
        <div className="relative mt-3 grid grid-cols-2 border-b border-white/15">
          <span className="pointer-events-none absolute bottom-0 h-0.5 w-1/2 bg-[#FFC000] transition-transform duration-300 ease-out" style={{ transform: method === "crypto" ? "translateX(100%)" : "translateX(0)" }} />
          <button type="button" onClick={() => setMethod("card")} className="flex flex-col items-center gap-2 py-3">
            <span className="text-base font-semibold text-white">Credit / debit card</span>
            <CardMarks />
          </button>
          <button type="button" onClick={() => setMethod("crypto")} className="flex flex-col items-center gap-2 py-3">
            <span className="text-base font-semibold text-white">Crypto</span>
            <CryptoMarks />
          </button>
        </div>
        <p className="mt-5 flex items-center justify-center gap-3 text-xs font-semibold tracking-[0.16em] text-white">
          <span className="text-[#FFC000]">STEP 2</span>
          <span>SELECT GOLD</span>
        </p>
        <div className="mt-3 grid grid-cols-4 gap-3">
          {KUP_PACKS.map((pack) => (
            <button key={pack.kups} type="button" onClick={() => { onBuy(pack.kups); close(); }} className="flex aspect-[5/9] flex-col overflow-hidden rounded-3xl border border-white/15 text-left hover:border-white/40">
              <span className="px-4 pt-4 text-right text-sm text-white/85">${pack.price.toFixed(2)}</span>
              <span className="flex flex-1 flex-col items-center justify-center px-4">
                <span className="flex size-24 items-center justify-center rounded-full border border-white/25">
                  <img src="/gold.png" alt="" className="size-16 object-contain" />
                </span>
                <span className="mt-3 text-3xl font-semibold text-[#ffe7a8]">{pack.kups.toLocaleString()}</span>
              </span>
              <span className="border-t border-white/10 px-3 py-3 text-center text-xs leading-4 text-white/70">
                <span className="block">{pack.base.toLocaleString()} Gold</span>
                <span className="block text-[#ffe7a8]">+ {pack.bonus.toLocaleString()} bonus Gold</span>
              </span>
            </button>
          ))}
        </div>
        <p className="mt-4 text-center text-[11px] text-white/45">By selecting a Gold package, you agree to the Terms of Service and Refund Policy. Applicable taxes calculated at checkout.</p>
      </div>
    </div>
  );
}

function SlidingTabs({ tabs, active, pageKey, onPick }: { tabs: { id: string; label: string }[]; active: string; pageKey: string; onPick: (id: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const pageRef = useRef("");
  const [bar, setBar] = useState({ left: 0, animate: false });
  const key = tabs.map((tab) => `${tab.id}:${tab.label}`).join("|");
  useLayoutEffect(() => {
    const node = row.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(active)}"]`);
    if (!node) {
      setBar((prev) => (prev.left === -40 ? prev : { left: -40, animate: false }));
      return;
    }
    const left = node.offsetLeft + node.offsetWidth / 2 - 14;
    const jumped = pageRef.current !== pageKey;
    pageRef.current = pageKey;
    setBar((prev) => (prev.left === left && prev.animate === !jumped ? prev : { left, animate: !jumped }));
  }, [active, key, pageKey]);
  if (tabs.length === 0) return null;
  return (
    <div ref={row} className="relative flex items-center pl-4">
      {tabs.map((tab) => (
        <button key={tab.id} type="button" data-tab={tab.id} onClick={() => onPick(tab.id)} className={`w-28 shrink-0 truncate px-1 py-1 text-center text-lg ${active === tab.id ? "font-semibold" : "text-muted"}`}>
          {tab.label}
        </button>
      ))}
      <span className={`absolute bottom-0 h-0.5 w-7 bg-white ${bar.animate ? "transition-all duration-300 ease-out" : ""}`} style={{ left: bar.left }} />
    </div>
  );
}

function Thumb({ hue, label, ratio }: { hue: number; label: string; ratio: string }) {
  return (
    <div className={`relative w-full overflow-hidden bg-[#111] ${ratio}`} style={{ background: `linear-gradient(160deg, hsl(${hue} 42% 28%), hsl(${(hue + 40) % 360} 30% 12%))` }}>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-medium text-white/80">{label}</span>
    </div>
  );
}

function HomeFeed({ tab }: { tab: HomeTab }) {
  if (tab === "clips") return <ClipsPage />;
  if (tab === "movies") return <MoviesPage />;
  if (tab === "live") return <LivePage />;
  return (
    <section className="h-full w-full overflow-y-auto px-6 pt-16 pb-6">
      <h2 className="mb-4 text-lg font-semibold">LiveCams</h2>
      <div className="mb-8 grid grid-cols-5 gap-4">
        {liveRooms.slice(0, 5).map((room) => (
          <LiveCard key={room.title} room={room} />
        ))}
      </div>
      <h2 className="mb-4 text-lg font-semibold">Movies</h2>
      <div className="mb-8 grid grid-cols-5 gap-4">
        {movieCards.slice(0, 12).map((movie) => (
          <MovieCard key={movie.title} movie={movie} />
        ))}
      </div>
      <h2 className="mb-4 text-lg font-semibold">Clips</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
        {clipCards.map((clip) => (
          <div key={clip.handle} className="overflow-hidden rounded-xl bg-[#1a1a1a]">
            <Thumb hue={clip.hue} label={clip.user} ratio="aspect-[3/4]" />
            <p className="truncate px-3 py-2 text-xs text-muted">{clip.caption}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function LiveCard({ room }: { room: (typeof liveRooms)[number] }) {
  return (
    <div className="overflow-hidden rounded-xl bg-[#1a1a1a]">
      <div className="relative">
        <Thumb hue={room.hue} label={room.host} ratio="aspect-video" />
        <span className="absolute top-2 right-2 size-2.5 rounded-full bg-rose-500" />
      </div>
      <div className="flex items-center justify-between gap-2 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{room.title}</p>
          <p className="truncate text-xs text-muted">{room.host}</p>
        </div>
        <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted">
          <span className="flex items-center gap-1">
            <User className="size-3.5" />
            {room.viewers.toLocaleString()}
          </span>
          <span className="flex items-center gap-1">
            <Heart className="size-3.5" />
            {room.rating}
          </span>
        </span>
      </div>
    </div>
  );
}

function MovieCard({ movie }: { movie: (typeof movieCards)[number] }) {
  return (
    <div className="overflow-hidden rounded-xl bg-[#1a1a1a]">
      <div className="relative">
        <Thumb hue={movie.hue} label={movie.title} ratio="aspect-video" />
        <span className="absolute right-2 bottom-2 rounded bg-black/70 px-2 py-0.5 text-xs">{movie.length}</span>
      </div>
      <div className="p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-medium">{movie.title}</span>
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
            <Eye className="size-3.5" />
            {movie.views}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-muted">{movie.creator}</p>
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
            <Heart className="size-3.5" />
            {movie.rating}
          </span>
        </div>
      </div>
    </div>
  );
}

function LivePage() {
  return (
    <section className="h-full w-full overflow-y-auto p-4">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
        {liveRooms.map((room) => (
          <LiveCard key={room.title} room={room} />
        ))}
      </div>
    </section>
  );
}

function MoviesPage() {
  return (
    <section className="h-full w-full overflow-y-auto p-4">
      <div className="grid grid-cols-5 gap-4">
        {movieCards.map((movie) => (
          <MovieCard key={movie.title} movie={movie} />
        ))}
      </div>
    </section>
  );
}

function ClipsPage() {
  const root = useRef<HTMLElement>(null);
  const indexRef = useRef(0);
  const gesture = useRef(false);
  const quiet = useRef(0);
  const [index, setIndex] = useState(0);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const clip = clipCards[index];

  const go = (dir: number) => {
    const next = Math.max(0, Math.min(clipCards.length - 1, indexRef.current + dir));
    if (next === indexRef.current) return;
    indexRef.current = next;
    setIndex(next);
  };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (Math.abs(event.deltaY) < 4) return;
      window.clearTimeout(quiet.current);
      quiet.current = window.setTimeout(() => {
        gesture.current = false;
      }, 280);
      if (gesture.current) return;
      gesture.current = true;
      goRef.current(event.deltaY > 0 ? 1 : -1);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", onWheel);
      window.clearTimeout(quiet.current);
    };
  }, []);

  return (
    <section ref={root} className="relative h-full w-full overflow-hidden">
      <div className="h-full transition-transform duration-500 ease-out" style={{ transform: `translateY(-${index * 100}%)` }}>
        {clipCards.map((item) => (
          <div key={item.handle} className="flex h-full -translate-x-28 items-center justify-center">
            <div className="relative h-[88%] aspect-[9/16] overflow-hidden rounded-2xl" style={{ background: `linear-gradient(180deg, hsl(${item.hue} 40% 32%), #111 70%)` }}>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pt-16">
                <p className="text-sm font-semibold">{item.user}</p>
                <p className="mt-1 text-sm text-white/90">{item.caption}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 flex -translate-x-28 items-center justify-center">
        <div className="flex h-[88%] items-end gap-3">
          <div className="aspect-[9/16] h-full" />
          <div className="pointer-events-auto flex flex-col items-center gap-6 pb-10">
            <div className="flex size-12 items-center justify-center rounded-full bg-white/10 text-sm font-semibold">{clip.user.slice(0, 1)}</div>
            <button type="button" onClick={() => setLiked((v) => ({ ...v, [clip.handle]: !v[clip.handle] }))} className="flex flex-col items-center gap-1 text-xs">
              <Heart className={`size-7 ${liked[clip.handle] ? "fill-rose-500 text-rose-500" : ""}`} />
              {(clip.likes + (liked[clip.handle] ? 1 : 0)).toLocaleString()}
            </button>
            <button type="button" className="flex flex-col items-center gap-1 text-xs">
              <MessageCircle className="size-7" />
              {clip.comments}
            </button>
            <button type="button" onClick={() => setSaved((v) => ({ ...v, [clip.handle]: !v[clip.handle] }))} className="flex flex-col items-center text-xs">
              <Bookmark className={`size-7 ${saved[clip.handle] ? "fill-[#FFC000] text-[#FFC000]" : ""}`} />
            </button>
            <button type="button" className="flex flex-col items-center text-xs">
              <Share className="size-7" />
            </button>
          </div>
        </div>
      </div>
      <div className="absolute top-1/2 right-4 flex -translate-y-1/2 flex-col gap-3">
        <button type="button" aria-label="Previous clip" disabled={index === 0} onClick={() => go(-1)} className="flex size-10 items-center justify-center rounded-full border border-line bg-surface disabled:opacity-30">
          <ChevronUp className="size-5" />
        </button>
        <button type="button" aria-label="Next clip" disabled={index === clipCards.length - 1} onClick={() => go(1)} className="flex size-10 items-center justify-center rounded-full border border-line bg-surface disabled:opacity-30">
          <ChevronDown className="size-5" />
        </button>
      </div>
    </section>
  );
}

type FeedPost = {
  id: string;
  url: string;
  kind: "image" | "video";
  caption: string;
  author: string;
  handle: string;
  avatar: string;
  time: string;
  likes: number;
  comments: number;
  reposts: number;
  liked?: boolean;
  reposted?: boolean;
  saved?: boolean;
};
let feedPosts: FeedPost[] = [
  { id: "reel-1", url: "/feed/reel-1.jpg", kind: "image", caption: "Out late. The street was quiet.", author: "Noah", handle: "noah", avatar: "/feed/reel-1.jpg", time: "2h", likes: 128, comments: 14, reposts: 6 },
  { id: "reel-2", url: "/feed/reel-2.jpg", kind: "image", caption: "Soft light after a long day.", author: "Aria", handle: "aria", avatar: "/feed/reel-2.jpg", time: "5h", likes: 86, comments: 9, reposts: 2 },
  { id: "feature-1", url: "/feed/feature-1.jpg", kind: "image", caption: "Stay a little longer.", author: "Jules", handle: "jules", avatar: "/feed/feature-1.jpg", time: "8h", likes: 240, comments: 31, reposts: 11 },
  { id: "feature-2", url: "/feed/feature-2.jpg", kind: "image", caption: "No talking. Just this.", author: "Leo", handle: "leo", avatar: "/feed/feature-2.jpg", time: "1d", likes: 64, comments: 4, reposts: 1 },
  { id: "feature-3", url: "/feed/feature-3.jpg", kind: "image", caption: "Come closer.", author: "Maya", handle: "maya", avatar: "/feed/feature-3.jpg", time: "1d", likes: 152, comments: 18, reposts: 7 },
  { id: "feature-4", url: "/feed/feature-4.jpg", kind: "image", caption: "Still here.", author: "Owen", handle: "owen", avatar: "/feed/feature-4.jpg", time: "2d", likes: 73, comments: 5, reposts: 3 },
];
let feedScroller: HTMLDivElement | null = null;
const postListeners = new Set<() => void>();
let feedRefreshing = false;
const refreshListeners = new Set<() => void>();

function setFeedRefreshing(value: boolean) {
  feedRefreshing = value;
  refreshListeners.forEach((listener) => listener());
}

function subscribeRefreshing(listener: () => void) {
  refreshListeners.add(listener);
  return () => refreshListeners.delete(listener);
}

function getRefreshing() {
  return feedRefreshing;
}

function refreshHomeFeed() {
  if (feedRefreshing) return;
  setFeedRefreshing(true);
  const apply = () => {
    const next = [...feedPosts].sort(() => Math.random() - 0.5);
    const stamp = Date.now();
    feedPosts = next.map((post, index) => ({ ...post, id: `${post.url}-${stamp}-${index}`, liked: false, reposted: false, saved: false }));
    postListeners.forEach((listener) => listener());
  };
  const hideThenSwap = () => {
    setFeedRefreshing(false);
    window.setTimeout(apply, 300);
  };
  const node = feedScroller ?? document.querySelector(".k-home-scroll");
  if (!(node instanceof HTMLElement) || node.scrollTop < 12) {
    window.setTimeout(hideThenSwap, 480);
    return;
  }
  const start = node.scrollTop;
  const duration = 480;
  const t0 = performance.now();
  const frame = (now: number) => {
    const p = Math.min(1, (now - t0) / duration);
    const eased = p < 0.5 ? 4 * p * p * p : 1 - ((-2 * p + 2) ** 3) / 2;
    node.scrollTop = start * (1 - eased);
    if (p < 1) requestAnimationFrame(frame);
    else hideThenSwap();
  };
  requestAnimationFrame(frame);
}

function goHome() {
  const here = useMessenger.getState().nav;
  useMessenger.getState().setNav("home");
  if (here === "home") refreshHomeFeed();
}

function subscribePosts(listener: () => void) {
  postListeners.add(listener);
  return () => postListeners.delete(listener);
}

function getPosts() {
  return feedPosts;
}

function addPost(post: FeedPost) {
  feedPosts = [post, ...feedPosts];
  postListeners.forEach((listener) => listener());
}

const communityRows: { id: string; name: string; items: { id: string; name: string }[] }[] = [
  {
    id: "suggested",
    name: "Suggested",
    items: [
      { id: "after-dark", name: "After dark" },
      { id: "montreal", name: "Montreal nights" },
      { id: "gym", name: "Gym crew" },
      { id: "new-faces", name: "New faces" },
      { id: "voice", name: "Voice notes" },
      { id: "weekend", name: "Weekend plans" },
    ],
  },
  {
    id: "trending",
    name: "Trending",
    items: [
      { id: "late", name: "Late texts" },
      { id: "soft", name: "Soft launch" },
      { id: "city", name: "City lights" },
      { id: "private", name: "Private circle" },
      { id: "slow", name: "Slow replies" },
    ],
  },
  {
    id: "new",
    name: "New",
    items: [
      { id: "joined", name: "Just joined" },
      { id: "first", name: "First post" },
      { id: "ask", name: "Ask me" },
      { id: "open", name: "Open chat" },
      { id: "hello", name: "Say hello" },
    ],
  },
  {
    id: "creative",
    name: "Creative",
    items: [
      { id: "photos", name: "Photo dumps" },
      { id: "fit", name: "Fit check" },
      { id: "travel", name: "Travel" },
      { id: "music", name: "Music" },
      { id: "style", name: "Style" },
    ],
  },
];

const communities = communityRows.flatMap((row) => row.items);

function useCatalog(q: string) {
  const feed = useSyncExternalStore(subscribePosts, getPosts, getPosts);
  const [people, setPeople] = useState<PersonHit[]>([]);
  useEffect(() => {
    if (!q) {
      setPeople([]);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      void searchPeople({ data: { q } })
        .then((rows) => {
          if (alive) setPeople(rows);
        })
        .catch(() => {
          if (alive) setPeople([]);
        });
    }, 180);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [q]);
  const posts = q
    ? feed.filter((post) => `${post.caption} ${post.author} ${post.handle}`.toLowerCase().includes(q))
    : [];
  const groups = q ? communities.filter((item) => item.name.toLowerCase().includes(q)) : [];
  return { people, posts, groups };
}

function SearchHits({ q, scope = "all" }: { q: string; scope?: "all" | "communities" | "collection" }) {
  const { people, posts, groups } = useCatalog(q);
  const library = useLibrary();
  const setNav = useMessenger((s) => s.setNav);
  const setViewing = useMessenger((s) => s.setViewing);
  const { t } = useI18n();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [q]);
  if (!q) return null;

  if (scope === "collection") {
    const owned = library.boards.flatMap((board) => board.postIds.map((id) => library.posts[id])).filter(Boolean);
    const unique = [...new Map(owned.map((post) => [post.id, post])).values()];
    const postHits = unique.filter((post) => post.caption.toLowerCase().includes(q));
    const peopleHits = [...new Map(unique.filter((post) => post.author.toLowerCase().includes(q)).map((post) => [post.author, post])).values()];
    const kupies = ["Clone A", "Clone B"].filter((name) => name.toLowerCase().includes(q));
    const empty = postHits.length + peopleHits.length + kupies.length === 0;
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        {empty ? <p className="px-2 py-4 text-sm text-muted">{t("nothingMatches")}</p> : null}
        {peopleHits.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">{t("people")}</p> : null}
        {peopleHits.map((post) => (
          <p key={post.author} className="px-2 py-3 text-base font-medium">{post.author}</p>
        ))}
        {kupies.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">Clones</p> : null}
        {kupies.map((name) => (
          <button key={name} type="button" onClick={() => setNav("purchases")} className="flex w-full items-center px-2 py-3 text-left text-base font-medium">{name}</button>
        ))}
        {postHits.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">Posts</p> : null}
        {postHits.map((post) => (
          <p key={post.id} className="truncate px-2 py-3 text-base font-medium">{post.caption || post.author}</p>
        ))}
      </div>
    );
  }

  const rest = people.length + posts.length;
  const showRest = scope !== "communities" || more;
  const empty = scope === "communities" ? groups.length + rest === 0 : people.length + posts.length + groups.length === 0;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {empty ? <p className="px-2 py-4 text-sm text-muted">{t("nothingMatches")}</p> : null}
      {scope === "communities" && groups.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">{t("communities")}</p> : null}
      {scope === "communities"
        ? groups.map((group) => (
            <button key={group.id} type="button" onClick={() => setNav("communities")} className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left">
              <span className="inline-flex size-11 items-center justify-center rounded-full bg-canvas"><Users className="size-5" /></span>
              <span className="truncate text-base font-medium">{group.name}</span>
            </button>
          ))
        : null}
      {scope !== "communities" && people.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">{t("people")}</p> : null}
      {scope !== "communities"
        ? people.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                setNav("home");
                setViewing(person.username);
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left"
            >
              <img src={person.image || "/default-avatar.png"} alt="" className="size-11 rounded-full object-cover" />
              <span className="min-w-0">
                <span className="block truncate text-base font-medium">{person.displayName}</span>
                <span className="block truncate text-sm text-muted">@{person.username}</span>
              </span>
            </button>
          ))
        : null}
      {scope !== "communities" && groups.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">{t("communities")}</p> : null}
      {scope !== "communities"
        ? groups.map((group) => (
            <button key={group.id} type="button" onClick={() => setNav("communities")} className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left">
              <span className="inline-flex size-11 items-center justify-center rounded-full bg-canvas"><Users className="size-5" /></span>
              <span className="truncate text-base font-medium">{group.name}</span>
            </button>
          ))
        : null}
      {scope !== "communities" && posts.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">Posts</p> : null}
      {scope !== "communities"
        ? posts.map((post) => (
            <button key={post.id} type="button" onClick={() => setNav("home")} className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left">
              <span className="inline-flex size-11 items-center justify-center rounded-full bg-canvas"><Video className="size-5" /></span>
              <span className="truncate text-base font-medium">{post.caption || post.author}</span>
            </button>
          ))
        : null}
      {scope === "communities" && !more && (people.length > 0 || posts.length > 0) ? (
        <button type="button" onClick={() => setMore(true)} className="px-2 py-3 text-sm font-semibold text-accent">
          See more
        </button>
      ) : null}
      {showRest && scope === "communities" ? (
        <>
          {people.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">{t("people")}</p> : null}
          {people.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                setNav("home");
                setViewing(person.username);
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left"
            >
              <img src={person.image || "/default-avatar.png"} alt="" className="size-11 rounded-full object-cover" />
              <span className="min-w-0">
                <span className="block truncate text-base font-medium">{person.displayName}</span>
                <span className="block truncate text-sm text-muted">@{person.username}</span>
              </span>
            </button>
          ))}
          {posts.length ? <p className="px-2 pt-3 pb-1 text-xs font-semibold text-muted">Posts</p> : null}
          {posts.map((post) => (
            <button key={post.id} type="button" onClick={() => setNav("home")} className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left">
              <span className="inline-flex size-11 items-center justify-center rounded-full bg-canvas"><Video className="size-5" /></span>
              <span className="truncate text-base font-medium">{post.caption || post.author}</span>
            </button>
          ))}
        </>
      ) : null}
    </div>
  );
}

function patchPost(id: string, patch: Partial<FeedPost>) {
  feedPosts = feedPosts.map((post) => (post.id === id ? { ...post, ...patch } : post));
  postListeners.forEach((listener) => listener());
}

function ForYouFeed({ mode }: { mode: "forYou" | "subscribed" }) {
  const posts = useSyncExternalStore(subscribePosts, getPosts, getPosts);
  const [handles, setHandles] = useState<string[] | null>(null);
  useEffect(() => {
    if (mode !== "subscribed") return;
    let alive = true;
    void listFollowing()
      .then((names) => {
        if (alive) setHandles(names);
      })
      .catch(() => {
        if (alive) setHandles([]);
      });
    return () => {
      alive = false;
    };
  }, [mode]);
  const shown = mode === "subscribed" ? posts.filter((post) => handles?.includes(post.handle)) : posts;
  if (mode === "subscribed" && (handles === null || shown.length === 0)) {
    return (
      <div className="mx-auto w-full max-w-[600px] px-6 py-16 text-center">
        {handles === null ? null : (
          <>
            <p className="text-base font-semibold">Nothing to see here.</p>
            <p className="mt-1 text-sm text-muted">Follow some more people.</p>
            <button type="button" className="k-brand mt-5 h-10 rounded-full px-5 text-sm font-semibold">
              Find people
            </button>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="mx-auto w-[calc(50%+300px)] max-w-full">
      {shown.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </div>
  );
}

function RepostIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.2 7.4a6.4 6.4 0 0 1 10.2.6" />
      <path d="M15.6 4.8 18.2 8.1 14.7 9.2" />
      <path d="M16.8 16.6a6.4 6.4 0 0 1-10.2-.6" />
      <path d="M8.4 19.2 5.8 15.9 9.3 14.8" />
    </svg>
  );
}

function PostCard({ post }: { post: FeedPost }) {
  const library = useLibrary();
  const [menu, setMenu] = useState(false);
  const [boardsOpen, setBoardsOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [reply, setReply] = useState(false);
  const [draft, setDraft] = useState("");
  const [burst, setBurst] = useState(0);
  const shot = { id: post.url, url: post.url, kind: post.kind, caption: post.caption, author: post.author };
  const saved = library.boards.find((board) => board.id === "saved")?.postIds.includes(post.url) ?? false;
  const liked = library.likes.includes(post.url);

  function like() {
    const on = toggleLike(shot);
    if (on) {
      setBurst((n) => n + 1);
      recordHistory(shot);
    }
    patchPost(post.id, { liked: on, likes: post.likes + (on ? 1 : -1) });
  }
  function repost() {
    patchPost(post.id, { reposted: !post.reposted, reposts: post.reposts + (post.reposted ? -1 : 1) });
  }
  function bookmark() {
    if (saved) {
      removeFromBoard("saved", shot.id);
      setBoardsOpen(false);
      return;
    }
    addToBoard("saved", shot);
    recordHistory(shot);
    setBoardsOpen(true);
    setNaming(false);
  }

  return (
    <article className="mx-3 my-3 rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="flex gap-3">
        <img src={post.avatar} alt="" className="size-10 shrink-0 rounded-full object-cover" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate text-[15px] font-semibold">{post.author}</span>
            <span className="text-[15px] text-muted">· {post.time}</span>
            <button type="button" aria-label="More" onClick={() => setMenu((open) => !open)} className="ml-auto inline-flex size-8 items-center justify-center rounded-full text-muted">
              <MoreHorizontal className="size-4" />
            </button>
          </div>
          {post.caption ? <p className="mt-1 text-[15px] leading-snug">{post.caption}</p> : null}
        </div>
      </div>
      <button type="button" className="mt-3 block w-full overflow-hidden rounded-2xl bg-black" onClick={() => { recordHistory(shot); openMedia(post.url, post.kind); }}>
        {post.kind === "video" ? (
          <video src={post.url} className="pointer-events-none mx-auto max-h-[32rem] w-full bg-black object-contain object-center" muted playsInline />
        ) : (
          <img src={post.url} alt="" className="mx-auto max-h-[32rem] w-full object-cover object-center" />
        )}
      </button>
      <div className="relative mt-1 flex items-center text-muted">
            <button type="button" onClick={like} className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm ${liked ? "text-rose-500" : "hover:text-rose-500"}`}>
              <Heart key={burst} className={`size-[18px] ${liked ? "fill-rose-500" : ""} ${burst ? "k-like" : ""}`} />
              {post.likes > 0 ? post.likes : null}
            </button>
            <button type="button" onClick={() => setReply((open) => !open)} className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm hover:text-emerald-500">
              <MessageCircle className="size-[18px]" />
              {post.comments > 0 ? post.comments : null}
            </button>
            <button type="button" onClick={repost} className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm ${post.reposted ? "text-orange-500" : "hover:text-orange-500"}`}>
              <RepostIcon className="size-[18px]" />
              {post.reposts > 0 ? post.reposts : null}
            </button>
            <div className="ml-auto flex items-center">
              <button type="button" onClick={bookmark} className={`relative z-30 inline-flex items-center rounded-full px-2 py-1.5 ${saved ? "text-sun" : "hover:text-sun"}`}>
                <Bookmark className={`size-[18px] ${saved ? "fill-current" : ""}`} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const link = `${window.location.origin}/?post=${post.id}`;
                  void navigator.clipboard.writeText(link);
                }}
                className="inline-flex items-center rounded-full px-2 py-1.5"
              >
                <Share className="size-[18px]" />
              </button>
            </div>
            {boardsOpen ? (
              <>
                <button type="button" aria-label="Close" className="fixed inset-0 z-20 cursor-default" onClick={() => setBoardsOpen(false)} />
                <div className="absolute right-0 bottom-12 z-30 w-60 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-lg">
                {library.boards.map((board) => {
                  const on = board.postIds.includes(post.url);
                  return (
                    <button key={board.id} type="button" onClick={() => toggleBoard(board.id, shot)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm">
                      <span className="min-w-0 flex-1 truncate">{board.name}</span>
                      {on ? <Check className="size-4 shrink-0" /> : null}
                    </button>
                  );
                })}
                {naming ? (
                  <form
                    className="border-t border-line px-3 py-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const id = createBoard(name);
                      if (!id) return;
                      setName("");
                      setNaming(false);
                    }}
                  >
                    <input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Collection name" className="h-9 w-full rounded-full bg-canvas px-3 text-sm outline-none" />
                  </form>
                ) : (
                  <button type="button" onClick={() => setNaming(true)} className="flex w-full items-center gap-2 border-t border-line px-4 py-2.5 text-left text-sm font-medium">
                    <Plus className="size-4" />
                    Add a collection
                  </button>
                )}
              </div>
              </>
            ) : null}
            {menu ? (
              <div className="absolute right-10 bottom-12 z-20 w-48 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-lg">
                <button type="button" onClick={() => { bookmark(); setMenu(false); }} className="block w-full px-4 py-2.5 text-left text-sm font-medium">
                  {saved ? "Saved" : "Add to Saved"}
                </button>
              </div>
            ) : null}
          </div>
          {reply ? (
            <form
              className="mt-2 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                patchPost(post.id, { comments: post.comments + 1 });
                setDraft("");
                setReply(false);
              }}
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a comment" className="h-10 flex-1 rounded-full bg-canvas px-4 text-sm outline-none" />
              <button type="submit" className="text-sm font-semibold text-accent">Send</button>
            </form>
          ) : null}
    </article>
  );
}

function CreatePost({ onClose }: { onClose: () => void }) {
  const setNav = useMessenger((s) => s.setNav);
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [caption, setCaption] = useState("");

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const kind = file?.type.startsWith("video/") ? "video" : "image";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface">
      <header className="flex h-14 items-center justify-between px-2">
        <button type="button" aria-label={t("back")} onClick={onClose} className="inline-flex size-10 items-center justify-center rounded-full">
          <X className="size-6" />
        </button>
        <h1 className="text-base font-semibold">{t("newPost")}</h1>
        <button
          type="button"
          disabled={!file}
          onClick={() => {
            if (!file || !preview) return;
            const url = URL.createObjectURL(file);
            addPost({ id: `${Date.now()}`, url, kind, caption: caption.trim(), author: "You", handle: "you", avatar: "/default-avatar.png", time: "now", likes: 0, comments: 0, reposts: 0 });
            setNav("home");
            onClose();
          }}
          className="h-9 rounded-full px-4 text-sm font-semibold text-white disabled:opacity-40 k-brand"
        >
          {t("newPost")}
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-8">
        <label className="flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-3xl bg-canvas text-muted">
          {preview ? (
            kind === "video" ? <video src={preview} className="size-full object-cover" muted playsInline /> : <img src={preview} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-2 text-sm font-medium">
              <ImageIcon className="size-8" />
              {t("newPost")}
            </span>
          )}
          <input
            type="file"
            accept="image/*,video/*"
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          rows={3}
          placeholder={t("message")}
          className="resize-none rounded-2xl border border-line bg-canvas px-4 py-3 text-base outline-none placeholder:text-muted"
        />
      </div>
    </div>
  );
}

let noteCache: AppNote[] = [];
let noteMore = false;
let noteBusy = false;
let noteStamp = 0;
const noteListeners = new Set<() => void>();

function emitNotes() {
  noteListeners.forEach((listener) => listener());
}

function publishNotes(rows: AppNote[]) {
  noteStamp += 1;
  noteCache = rows;
  emitNotes();
}

function publishLatestNotes(rows: AppNote[], more: boolean) {
  const ids = new Set(rows.map((note) => note.id));
  const older = noteCache.length > 10 ? noteCache.filter((note) => !ids.has(note.id)) : [];
  noteStamp += 1;
  noteCache = [...rows, ...older];
  if (older.length === 0) noteMore = more;
  emitNotes();
}

function appendNotes(rows: AppNote[], more: boolean) {
  const ids = new Set(noteCache.map((note) => note.id));
  noteCache = [...noteCache, ...rows.filter((note) => !ids.has(note.id))];
  noteMore = more;
  noteBusy = false;
  emitNotes();
}

function useNotes() {
  return useSyncExternalStore(
    (listener) => {
      noteListeners.add(listener);
      return () => noteListeners.delete(listener);
    },
    () => noteCache,
    () => noteCache,
  );
}

function useNoteBusy() {
  return useSyncExternalStore(
    (listener) => {
      noteListeners.add(listener);
      return () => noteListeners.delete(listener);
    },
    () => noteBusy,
    () => noteBusy,
  );
}

async function loadMoreNotes() {
  if (noteBusy || !noteMore) return;
  noteBusy = true;
  emitNotes();
  try {
    const page = await loadNotifications({ data: { offset: noteCache.length } });
    appendNotes(page.notes, page.more);
  } catch {
    noteBusy = false;
    emitNotes();
  }
}

function PhoneNotifications() {
  const notes = useNotes();
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
      <NotificationList notes={notes} />
    </section>
  );
}

type NoteFilter = "all" | "likes" | "follows" | "comments";
let noteFilter: NoteFilter = "all";
const noteFilterListeners = new Set<() => void>();

function setNoteFilter(value: NoteFilter) {
  noteFilter = value;
  noteFilterListeners.forEach((fn) => fn());
}

function useNoteFilter() {
  return useSyncExternalStore(
    (fn) => {
      noteFilterListeners.add(fn);
      return () => noteFilterListeners.delete(fn);
    },
    () => noteFilter,
    () => "all" as NoteFilter,
  );
}

function NotificationList({ notes }: { notes: AppNote[] }) {
  const { t } = useI18n();
  const setViewing = useMessenger((s) => s.setViewing);
  const tab = useNoteFilter();
  const [busy, setBusy] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const loading = useNoteBusy();
  const shown = notes.filter((note) => {
    if (note.kind === "message") return false;
    return tab === "all" ? true : tab === "likes" ? note.kind === "like" : tab === "follows" ? note.kind === "follow" : note.kind === "comment";
  });

  useEffect(() => {
    if (shown.length >= 8 || !noteMore || noteBusy) return;
    void loadMoreNotes();
  }, [notes.length, tab]);

  function onScroll() {
    const el = listRef.current;
    if (!el || noteBusy || !noteMore) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 64) void loadMoreNotes();
  }

  async function followBack(note: AppNote) {
    if (note.following || busy) return;
    setBusy(note.id);
    try {
      const saved = await setFollow({ data: { username: note.username, follow: true } });
      if (saved.ok) {
        publishNotes(noteCache.map((item) => (item.username === note.username ? { ...item, following: true } : item)));
      }
    } catch {
      /* leave the button ready to retry */
    }
    setBusy("");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {shown.length === 0 && !loading ? (
          <p className="px-6 py-16 text-center text-sm text-muted">{t("noNotifications")}</p>
        ) : (
          shown.map((note) => (
            <div key={note.id} className="flex w-full items-center gap-3 px-4 py-3">
              <button
                type="button"
                onClick={() => {
                  if (note.kind === "message") openDm({ id: note.userId, name: note.displayName, username: note.username, image: note.image });
                  else setViewing(note.username);
                }}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <img src={note.image || "/default-avatar.png"} alt="" className="size-11 rounded-full object-cover" />
                <span className="min-w-0 text-sm">
                  <span className="font-semibold">{note.displayName}</span>{" "}
                  <span className="text-muted">
                    {note.kind === "follow" ? t("subscribedToYou") : note.kind === "message" ? t("sentYouMessage") : note.kind === "like" ? t("likes") : t("comments")}
                  </span>
                </span>
              </button>
              {note.kind === "follow" ? (
                <button
                  type="button"
                  disabled={note.following || busy === note.id}
                  onClick={() => void followBack(note)}
                  className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${note.following ? "bg-canvas text-muted" : "k-brand"}`}
                >
                  {note.following ? t("followingBtn") : t("followBack")}
                </button>
              ) : null}
            </div>
          ))
        )}
        {loading ? (
          <div className="flex justify-center py-4">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function readRecentSearches() {
  try {
    const raw = JSON.parse(window.localStorage.getItem("kupidz-recent-searches") || "[]");
    return Array.isArray(raw) ? raw.filter((item) => typeof item === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

function rememberSearch(value: string) {
  const text = value.trim();
  if (text.length < 2) return readRecentSearches();
  const next = [text, ...readRecentSearches().filter((item) => item.toLowerCase() !== text.toLowerCase())].slice(0, 8);
  window.localStorage.setItem("kupidz-recent-searches", JSON.stringify(next));
  return next;
}

function RightSearch() {
  const nav = useMessenger((s) => s.nav);
  const query = useMessenger((s) => s.query);
  const setQuery = useMessenger((s) => s.setQuery);
  const { t } = useI18n();
  const q = query.trim().toLowerCase();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const notes = useNotes();
  const boxRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const bellNotes = notes.filter((note) => note.kind !== "message");
  const unseen = bellNotes.filter((note) => !note.seen).length;
  const scope = nav === "communities" ? "communities" : nav === "purchases" ? "collection" : "all";

  useEffect(() => {
    if (!open && !searchOpen) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (boxRef.current?.contains(target) || bellRef.current?.contains(target) || searchRef.current?.contains(target)) return;
      setOpen(false);
      setSearchOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, searchOpen]);

  function toggleNotes() {
    if (open) {
      setOpen(false);
      return;
    }
    setSearchOpen(false);
    void loadNotifications()
      .then((page) => {
        const alerts = page.notes.filter((note) => note.kind !== "message");
        publishLatestNotes(page.notes, page.more);
        setOpen(true);
        if (alerts.some((note) => !note.seen)) {
          void markNotificationsSeen({ data: { skip: "message" } }).then(() => {
            publishNotes(noteCache.map((note) => (note.kind === "message" ? note : { ...note, seen: true })));
          });
        }
      })
      .catch(() => setOpen(true));
  }

  function keepSearch(value: string) {
    setRecent(rememberSearch(value));
  }

  return (
    <aside className="relative ml-auto hidden h-full min-h-0 w-[23.4rem] min-w-[23.4rem] max-w-[23.4rem] shrink-0 flex-col overflow-y-auto border-l border-line md:flex">
      <div className="sticky top-0 z-20 bg-surface px-4 pt-3">
        <div ref={searchRef} className="relative">
          <div className="flex items-start gap-2">
            <button
              ref={bellRef}
              type="button"
              aria-label={t("notifications")}
              onClick={toggleNotes}
              className="relative z-30 inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface"
            >
              <Bell className="size-6" />
              {unseen > 0 ? <span className="absolute top-1 right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{unseen}</span> : null}
            </button>
            <div className="min-w-0 flex-1">
              <label className={`flex h-[3.3rem] items-center gap-3 border border-line bg-surface px-4 text-muted ${searchOpen ? "rounded-t-[1.65rem] rounded-b-none border-b-transparent" : "rounded-full"}`}>
                <Search className="size-5 shrink-0" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => {
                    setRecent(readRecentSearches());
                    setSearchOpen(true);
                    setOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") keepSearch(query);
                  }}
                  onBlur={() => keepSearch(query)}
                  placeholder={t("search")}
                  className="h-full w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
                />
              </label>
            </div>
          </div>
          <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${searchOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
            <div className="min-h-0 overflow-hidden">
              <div className="max-h-80 overflow-y-auto rounded-b-[1.25rem] rounded-tl-[1.25rem] border border-t-0 border-line bg-surface py-1">
                {q ? (
                  <SearchHits q={q} scope={scope} />
                ) : recent.length ? (
                  recent.map((item) => (
                    <button key={item} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQuery(item); keepSearch(item); }} className="block w-full truncate px-4 py-2.5 text-left text-sm">
                      {item}
                    </button>
                  ))
                ) : (
                  <p className="px-4 py-3 text-sm text-muted">No recent searches</p>
                )}
              </div>
            </div>
          </div>
          <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
            <div className="min-h-0 overflow-hidden">
              <div ref={boxRef} className="mt-2 max-h-[70vh] overflow-y-auto rounded-[1.65rem] border border-line bg-surface">
                <NotificationList notes={notes} />
              </div>
            </div>
          </div>
        </div>
      </div>
      {q && !searchOpen ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4">
          <SearchHits q={q} scope={scope} />
        </div>
      ) : null}
    </aside>
  );
}

function SupportPanel() {
  const setNav = useMessenger((s) => s.setNav);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { t } = useI18n();

  if (sentTo) {
    return (
      <section className="flex min-w-0 flex-1 flex-col bg-surface">
        <PanelHeader title={t("support")} />
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-canvas text-accent">
            <Check className="size-7" />
          </div>
          <p className="text-lg font-semibold">{t("requestReceived")}</p>
          <p className="mt-1 max-w-xs text-sm text-muted">{t("replyTo", { email: sentTo })}</p>
          <button type="button" onClick={() => setNav("home")} className="k-brand mt-6 h-11 rounded-full px-5 text-sm font-semibold">
            {t("backHome")}
          </button>
          <button type="button" onClick={() => setSentTo("")} className="mt-3 h-11 rounded-full bg-canvas px-5 text-sm font-semibold">
            {t("sendAnother")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-canvas">
      <PanelHeader title={t("support")} />
      <p className="border-b border-line bg-surface px-5 py-3 text-sm text-muted">{t("supportLead")}</p>
      <form
        className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-5"
        onSubmit={(e) => {
          e.preventDefault();
          const reply = email.trim();
          if (!name.trim() || !reply || !message.trim()) return;
          setBusy(true);
          setError("");
          const body = new FormData();
          body.set("name", name.trim());
          body.set("email", reply);
          body.set("message", message.trim());
          body.set("_replyto", reply);
          body.set("_subject", "MyHotClone support request");
          body.set("_template", "table");
          body.set("_captcha", "false");
          void fetch("https://formsubmit.co/ajax/help.kupidz@gmail.com", {
            method: "POST",
            headers: { Accept: "application/json" },
            body,
          })
            .then(async (res) => {
              const data = (await res.json().catch(() => null)) as { success?: string | boolean; message?: string } | null;
              const note = data?.message || "";
              if (/activat|confirm|verif/i.test(note)) {
                setError(t("confirmMail"));
                return;
              }
              if (!res.ok || data?.success === false || data?.success === "false") {
                setError(/rate limit/i.test(note) ? t("tryAgain") : t("sendFail"));
                return;
              }
              setSentTo(reply);
            })
            .catch(() => setError(t("sendFail")))
            .finally(() => setBusy(false));
        }}
      >
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t("name")}
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            className="h-11 rounded-2xl bg-surface px-4 text-base font-normal outline-none"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t("email")}
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className="h-11 rounded-2xl bg-surface px-4 text-base font-normal outline-none"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          {t("message")}
          <textarea
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={6}
            className="resize-none rounded-2xl bg-surface px-4 py-3 text-base font-normal outline-none"
          />
        </label>
        <button type="submit" disabled={busy} className="k-brand h-11 rounded-full text-sm font-semibold">
          {busy ? t("sending") : t("sendRequest")}
        </button>
        {error ? <p className="text-center text-sm text-muted">{error}</p> : null}
      </form>
    </section>
  );
}

function NotificationsPanel() {
  const [notes, setNotes] = useState<AppNote[]>([]);
  useEffect(() => {
    let alive = true;
    void loadNotifications()
      .then((page) => {
        if (!alive) return;
        setNotes(page.notes);
        if (page.notes.some((note) => !note.seen)) {
          void markNotificationsSeen({ data: { skip: "message" } }).then(() => {
            if (alive) setNotes((list) => list.map((note) => ({ ...note, seen: true })));
          });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
      <NotificationList notes={notes} />
    </section>
  );
}

function SearchPanel() {
  const query = useMessenger((s) => s.query);
  const setQuery = useMessenger((s) => s.setQuery);
  const setNav = useMessenger((s) => s.setNav);
  const { t } = useI18n();
  const q = query.trim().toLowerCase();

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-surface">
      <header className="border-b border-line px-2 pt-2 pb-4">
        <div className="flex items-center gap-1">
          <button type="button" aria-label={t("back")} onClick={() => setNav("home")} className="inline-flex size-10 items-center justify-center">
            <ChevronLeft className="size-6" />
          </button>
          <h1 className="text-lg font-semibold">{t("search")}</h1>
        </div>
        <label className="mt-3 flex h-11 items-center gap-2 rounded-full bg-canvas px-3 text-muted">
          <Search className="size-4 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search")}
            className="h-full w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
          />
        </label>
      </header>
      <SearchHits q={q} />
    </section>
  );
}

function OptionsPanel() {
  const unreadOnly = useMessenger((s) => s.unreadOnly);
  const setUnreadOnly = useMessenger((s) => s.setUnreadOnly);
  const { t } = useI18n();

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-canvas">
      <PanelHeader title={t("settings")} />
      <div className="mx-auto w-full max-w-lg px-4 py-4">
        <button
          type="button"
          onClick={() => setUnreadOnly(!unreadOnly)}
          className="flex h-14 w-full items-center justify-between rounded-2xl bg-surface px-4 text-left text-base font-medium"
        >
          {t("unreadOnly")}
          <span className={`inline-flex h-7 w-12 items-center rounded-full p-1 ${unreadOnly ? "k-brand" : "bg-bubble"}`}>
            <span className={`size-5 rounded-full bg-surface ${unreadOnly ? "ml-auto" : ""}`} />
          </span>
        </button>
        <p className="px-2 pt-3 text-sm text-muted">{t("unreadHint")}</p>
      </div>
    </section>
  );
}

function PanelHeader({ title }: { title: string }) {
  const setNav = useMessenger((s) => s.setNav);
  const { t } = useI18n();
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2">
      <button type="button" aria-label={t("back")} onClick={() => setNav("home")} className="inline-flex size-10 items-center justify-center">
        <ChevronLeft className="size-6" />
      </button>
      <h1 className="text-lg font-semibold">{title}</h1>
    </header>
  );
}

function LanguagePanel() {
  const { lang, setLang, t } = useI18n();
  const [pending, setPending] = useState<(typeof languages)[number]["id"] | null>(null);
  const pendingLabel = languages.find((item) => item.id === pending)?.label;

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-surface">
      <PanelHeader title={t("language")} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {languages.map((item) => {
          const active = item.id === lang;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPending(item.id === lang ? null : item.id)}
              className="flex h-14 w-full items-center justify-between px-5 text-left text-base"
            >
              <span className={active ? "font-semibold text-accent" : "font-medium"}>{item.label}</span>
              {active ? <Check className="size-5 text-accent" /> : null}
            </button>
          );
        })}
      </div>
      {pending && pendingLabel ? (
        <div className="absolute inset-0 z-50 flex items-center justify-center px-6">
          <button type="button" aria-label={text(pending, "cancel")} className="absolute inset-0 bg-black/60" onClick={() => setPending(null)} />
          <div
            role="dialog"
            aria-modal="true"
            dir={languages.find((item) => item.id === pending)?.dir}
            className="relative w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-xl"
          >
            <p className="text-lg font-semibold leading-snug">{text(pending, "confirmLanguage", { name: pendingLabel })}</p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setLang(pending);
                  setPending(null);
                }}
                className="k-brand h-11 rounded-full text-sm font-semibold"
              >
                {text(pending, "confirm")}
              </button>
              <button type="button" onClick={() => setPending(null)} className="h-11 rounded-full bg-canvas text-sm font-semibold">
                {text(pending, "cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function MessageSearch({
  q,
  dmInbox,
  chats,
  friends,
  dmPeerId,
  clock,
  onOpenChat,
}: {
  q: string;
  dmInbox: { id: string; name: string; username: string; image: string | null; lastText: string; lastAt: number; unread: number }[];
  chats: { id: string; title: string; box?: string }[];
  friends: { id: string; username: string; displayName: string; image: string | null }[];
  dmPeerId?: string;
  clock: number;
  onOpenChat: (id: string) => void;
}) {
  const primary = dmInbox.filter((row) => row.name.toLowerCase().includes(q) || row.username.toLowerCase().includes(q) || row.lastText.toLowerCase().includes(q));
  const kupies = chats.filter((chat) => chat.box === "persona" && chat.title.toLowerCase().includes(q));
  const seen = new Set(primary.map((row) => row.id));
  const friendHits = friends.filter((person) => !seen.has(person.id) && (person.displayName.toLowerCase().includes(q) || person.username.toLowerCase().includes(q)));
  if (primary.length + kupies.length + friendHits.length === 0) {
    return <p className="px-5 py-10 text-center text-sm text-muted">Nothing matches.</p>;
  }
  return (
    <>
      {primary.map((row) => (
        <button key={row.id} type="button" onClick={() => openDm({ id: row.id, name: row.name, username: row.username, image: row.image })} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${dmPeerId === row.id ? "bg-canvas" : "bg-surface"}`}>
          <img src={row.image || "/default-avatar.png"} alt="" className="size-12 shrink-0 rounded-full object-cover" />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-3">
              <span className="truncate text-base font-medium">{row.name}</span>
              <span className="shrink-0 text-xs text-muted">{formatListTime(row.lastAt, clock)}</span>
            </span>
            <span className="mt-0.5 block truncate text-sm text-muted">{row.lastText}</span>
          </span>
        </button>
      ))}
      {kupies.map((chat) => (
        <button key={chat.id} type="button" onClick={() => onOpenChat(chat.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-canvas text-sm font-semibold">{chat.title.slice(0, 1)}</span>
          <span className="truncate text-base font-medium">{chat.title}</span>
        </button>
      ))}
      {friendHits.map((person) => (
        <button
          key={person.id}
          type="button"
          onClick={() => openDm({ id: person.id, name: person.displayName, username: person.username, image: person.image })}
          className="flex w-full items-center gap-3 px-4 py-3 text-left"
        >
          <img src={person.image || "/default-avatar.png"} alt="" className="size-12 shrink-0 rounded-full object-cover" />
          <span className="min-w-0">
            <span className="block truncate text-base font-medium">{person.displayName}</span>
            <span className="block truncate text-sm text-muted">@{person.username}</span>
          </span>
        </button>
      ))}
    </>
  );
}

function ChatList({ hiddenOnMobile }: { hiddenOnMobile: boolean }) {
  const chats = useMessenger((s) => s.chats);
  const messages = useMessenger((s) => s.messages);
  const selectedId = useMessenger((s) => s.selectedId);
  const clock = useMessenger((s) => s.clock);
  const select = useMessenger((s) => s.select);
  const setCreating = useMessenger((s) => s.setCreating);
  const { t } = useI18n();
  const [inbox, setInbox] = useState<"primary" | "personas" | "requests">("primary");
  const [find, setFind] = useState("");
  const [menu, setMenu] = useState(false);
  const [finding, setFinding] = useState(false);
  const [friends, setFriends] = useState<{ id: string; username: string; displayName: string; image: string | null }[]>([]);
  const dmInbox = useDmInbox();
  const dmPeer = useDmActive();

  useEffect(() => {
    let alive = true;
    void listFriends()
      .then((rows) => {
        if (alive) setFriends(rows);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (dmPeer) setInbox("primary");
  }, [dmPeer]);

  const rows = useMemo(() => {
    const q = find.trim().toLowerCase();
    return chats
      .map((chat) => {
        const last = lastMessage(messages, chat.id);
        const unread = unreadCount(messages, chat.id);
        return { chat, last, unread };
      })
      .filter(({ chat, last }) => {
        const box = chat.box ?? "primary";
        if (inbox === "personas" && box !== "persona") return false;
        if (inbox === "requests" && box !== "request") return false;
        if (inbox === "primary") return false;
        if (!q) return true;
        const preview = previewText(last, chat).toLowerCase();
        return chat.title.toLowerCase().includes(q) || preview.includes(q);
      });
  }, [chats, messages, find, inbox]);

  return (
    <aside
      className={`${hiddenOnMobile ? "hidden md:flex" : "flex"} relative min-h-0 w-full shrink-0 flex-col overflow-hidden border-line bg-surface md:w-[28rem] md:border-r`}
    >
      <header className="px-4 pt-3">
        <label className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-muted">
          <Search className="size-4 shrink-0" />
          <input
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder={t("search")}
            className="h-full w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
          />
        </label>
        <div className="mt-3 flex items-center">
          <div className="relative min-w-0 flex-1">
            <div className="grid h-9 grid-cols-3">
              {(["personas", "primary", "requests"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInbox(id)}
                  className={`text-center text-[15px] whitespace-nowrap ${inbox === id ? "font-semibold" : "font-medium text-muted"}`}
                >
                  {t(id)}
                  {id === "primary" && dmInbox.some((row) => row.unread > 0) ? <span className="ml-1 inline-block size-2 rounded-full align-middle k-brand" /> : null}
                </button>
              ))}
            </div>
            <span
              className="absolute bottom-0 h-0.5 w-8 -translate-x-1/2 rounded-full bg-ink transition-[left] duration-150 ease-out"
              style={{ left: inbox === "personas" ? "16.666%" : inbox === "primary" ? "50%" : "83.333%" }}
            />
          </div>
          <div className="relative">
            <button
              type="button"
              aria-label={t("newMessage")}
              onClick={() => setMenu((open) => !open)}
              className="inline-flex size-9 shrink-0 items-center justify-center"
            >
              <SquarePen className="size-5" />
            </button>
            {menu ? (
              <div className="absolute top-11 right-0 z-30 w-40 rounded-2xl border border-line bg-canvas py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    setFinding(true);
                  }}
                  className="block w-full px-3 py-2 text-left text-sm font-medium"
                >
                  {t("newMessage")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    setCreating(true);
                  }}
                  className="block w-full px-3 py-2 text-left text-sm font-medium"
                >
                  {t("newKupies")}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {find.trim() ? (
          <MessageSearch
            q={find.trim().toLowerCase()}
            dmInbox={dmInbox}
            chats={chats}
            friends={friends}
            dmPeerId={dmPeer?.id}
            clock={clock}
            onOpenChat={(id) => {
              closeDm();
              select(id);
            }}
          />
        ) : inbox === "primary" ? (
          dmInbox.filter((row) => {
            const q = find.trim().toLowerCase();
            if (!q) return true;
            return row.name.toLowerCase().includes(q) || row.username.toLowerCase().includes(q) || row.lastText.toLowerCase().includes(q);
          }).length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">{t("noConversations")}</p>
          ) : (
            dmInbox
              .filter((row) => {
                const q = find.trim().toLowerCase();
                if (!q) return true;
                return row.name.toLowerCase().includes(q) || row.username.toLowerCase().includes(q) || row.lastText.toLowerCase().includes(q);
              })
              .map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => openDm({ id: row.id, name: row.name, username: row.username, image: row.image })}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left ${dmPeer?.id === row.id ? "bg-canvas" : "bg-surface"}`}
                >
                  {row.unread > 0 ? <span className="k-brand size-2.5 shrink-0 rounded-full" /> : <span className="size-2.5 shrink-0" />}
                  <img src={row.image || "/default-avatar.png"} alt="" className="size-12 shrink-0 rounded-full object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`truncate text-base ${row.unread ? "font-semibold" : "font-medium"}`}>{row.name}</span>
                      <span className="shrink-0 text-xs text-muted">{formatListTime(row.lastAt, clock)}</span>
                    </span>
                    <span className={`mt-0.5 block truncate text-sm ${row.unread ? "font-medium text-ink" : "text-muted"}`}>{row.lastText}</span>
                  </span>
                </button>
              ))
          )
        ) : rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">
            {chats.length === 0 ? t("noConversations") : t("noMatch")}
          </p>
        ) : (
          rows.map(({ chat, last, unread }) => {
            const person = chat.group ? undefined : personById(chat.memberIds[0]);
            const active = chat.id === selectedId;
            return (
              <button
                key={chat.id}
                type="button"
                onClick={() => {
                  closeDm();
                  select(chat.id);
                }}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left ${active ? "bg-canvas" : "bg-surface"}`}
              >
                <Avatar personId={person?.id} name={chat.title} group={chat.group} online={person?.online} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className={`truncate text-base ${unread ? "font-semibold" : "font-medium"}`}>
                      {chat.title}
                    </span>
                    <span className={`shrink-0 text-xs ${unread ? "font-semibold text-accent" : "text-muted"}`}>
                      {last ? formatListTime(last.at, clock) : ""}
                    </span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-3">
                    <span className={`truncate text-sm ${unread ? "font-medium text-ink" : "text-muted"}`}>
                      {previewText(last, chat)}
                    </span>
                    {unread > 0 ? (
                      <span className="k-brand inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold">
                        {unread}
                      </span>
                    ) : chat.muted ? (
                      <BellOff className="size-3.5 shrink-0 text-muted" />
                    ) : null}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>

      {finding ? <FriendSearch onClose={() => setFinding(false)} /> : null}
    </aside>
  );
}

function FriendSearch({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<{ id: string; username: string; displayName: string; image: string | null }[]>([]);
  useEffect(() => {
    let alive = true;
    void listFriends()
      .then((rows) => {
        if (alive) setPeople(rows);
      })
      .catch(() => {
        if (alive) setPeople([]);
      });
    return () => {
      alive = false;
    };
  }, []);
  const query = q.trim().toLowerCase();
  const shown = people.filter((person) => person.displayName.toLowerCase().includes(query) || person.username.toLowerCase().includes(query));
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-surface">
      <header className="flex h-14 items-center gap-2 border-b border-line px-2">
        <button type="button" aria-label={t("back")} onClick={onClose} className="inline-flex size-11 items-center justify-center rounded-full">
          <ChevronLeft className="size-5" />
        </button>
        <h2 className="text-lg font-semibold">{t("newMessage")}</h2>
      </header>
      <label className="mx-4 mt-3 flex h-11 items-center gap-2 rounded-full border border-line px-4 text-muted">
        <Search className="size-4" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} className="h-full w-full bg-transparent text-base text-ink outline-none" />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">{t("nothingMatches")}</p>
        ) : (
          shown.map((person) => (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                openDm({ id: person.id, name: person.displayName, username: person.username, image: person.image });
                onClose();
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-left"
            >
              <img src={person.image || "/default-avatar.png"} alt="" className="size-11 rounded-full object-cover" />
              <span>
                <span className="block text-base font-medium">{person.displayName}</span>
                <span className="block text-sm text-muted">@{person.username}</span>
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function DmThread() {
  const peer = useDmActive();
  const messages = useDmThread();
  const setViewing = useMessenger((s) => s.setViewing);
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastMine = [...messages].reverse().find((msg) => msg.mine);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send() {
    const body = text.trim();
    if (!body || !peer || busy) return;
    setBusy(true);
    setText("");
    try {
      const saved = await sendDm({ data: { userId: peer.id, text: body } });
      if (saved.ok) {
        const rows = await loadThread({ data: { userId: peer.id } });
        publishThread(rows);
        const inbox = await loadInbox();
        publishInbox(inbox);
      }
    } catch {
      setText(body);
    }
    setBusy(false);
  }

  if (!peer) return null;

  return (
    <>
      <header className="flex h-16 items-center gap-2 border-b border-line bg-surface px-2">
        <button type="button" aria-label={t("back")} onClick={() => closeDm()} className="inline-flex size-11 items-center justify-center rounded-full md:hidden">
          <ChevronLeft className="size-6" />
        </button>
        <button
          type="button"
          onClick={() => setViewing(peer.username, peer.id)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <img src={peer.image || "/default-avatar.png"} alt="" className="size-10 rounded-full object-cover" />
          <span className="min-w-0">
            <span className="block truncate text-base font-semibold">{peer.name}</span>
            <span className="block truncate text-sm text-muted">@{peer.username}</span>
          </span>
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-1">
          {messages.map((msg) => {
            const receipt = msg.id === lastMine?.id ? (msg.seen ? "seen" : "sent") : null;
            return (
              <div key={msg.id} className={`flex items-end gap-2 ${msg.mine ? "justify-end" : "justify-start"}`}>
                {msg.mine ? null : (
                  <button type="button" onClick={() => setViewing(peer.username, peer.id)} className="shrink-0">
                    <img src={peer.image || "/default-avatar.png"} alt="" className="size-8 rounded-full object-cover" />
                  </button>
                )}
                <div className="flex max-w-xs flex-col items-end">
                  <div className={`px-3 py-2 text-base leading-snug ${msg.mine ? "k-brand rounded-bubble rounded-br-md" : "rounded-bubble rounded-bl-md bg-bubble text-ink"}`}>
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                  {receipt === "sent" ? <p className="mt-1 mr-3 text-xs text-muted">{t("sent")}</p> : null}
                  {receipt === "seen" ? (
                    <img src={peer.image || "/default-avatar.png"} alt="" className="mt-1 mr-3 size-3.5 rounded-full object-cover" />
                  ) : null}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>
      </div>
      <form
        className="flex items-end gap-2 border-t border-line bg-surface px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("message")}
          className="h-11 min-w-0 flex-1 rounded-full bg-canvas px-4 text-base outline-none"
        />
        <button type="submit" disabled={busy || !text.trim()} className="k-brand h-11 rounded-full px-4 text-sm font-semibold disabled:opacity-40">
          Send
        </button>
      </form>
    </>
  );
}

function Thread({ hiddenOnMobile }: { hiddenOnMobile: boolean }) {
  const dmPeer = useDmActive();
  const selectedId = useMessenger((s) => s.selectedId);
  const chats = useMessenger((s) => s.chats);
  const messages = useMessenger((s) => s.messages);
  const typingChatId = useMessenger((s) => s.typingChatId);
  const sheet = useMessenger((s) => s.sheet);
  const chat = chats.find((c) => c.id === selectedId) ?? null;

  if (dmPeer && !selectedId) {
    return (
      <section className={`${hiddenOnMobile ? "hidden md:flex" : "flex"} relative min-w-0 flex-1 flex-col bg-chat`}>
        <DmThread />
      </section>
    );
  }

  return (
    <section className={`${hiddenOnMobile ? "hidden md:flex" : "flex"} relative min-w-0 flex-1 flex-col bg-chat`}>
      {chat ? (
        <>
          <ThreadHeader />
          <MessageList
            messages={messages.filter((m) => m.chatId === chat.id)}
            group={chat.group}
            typing={typingChatId === chat.id}
          />
          <Composer />
          {sheet === "info" ? <InfoSheet /> : null}
          {sheet === "attach" ? <AttachSheet /> : null}
        </>
      ) : (
        <EmptyThread />
      )}
    </section>
  );
}

function EmptyThread() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
      <img src="/default-avatar.png" alt="" className="size-16 rounded-2xl object-cover" />
      <h2 className="text-xl font-semibold">MyHotClone</h2>
      <p className="max-w-xs text-sm text-muted">Pick a chat, or start a new one. It stays on this device.</p>
    </div>
  );
}

function ThreadHeader() {
  const chats = useMessenger((s) => s.chats);
  const selectedId = useMessenger((s) => s.selectedId);
  const select = useMessenger((s) => s.select);
  const startCall = useMessenger((s) => s.startCall);
  const setSheet = useMessenger((s) => s.setSheet);
  const typingChatId = useMessenger((s) => s.typingChatId);
  const chat = chats.find((c) => c.id === selectedId)!;
  const person = chat.group ? undefined : personById(chat.memberIds[0]);
  const typing = typingChatId === chat.id;
  const status = typing ? "typing…" : person?.online ? "Active now" : chat.group ? `${chat.memberIds.length} people` : "Last seen recently";

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 px-3 pt-3 pb-16">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backdropFilter: "blur(5px)",
          WebkitBackdropFilter: "blur(5px)",
          maskImage: "linear-gradient(to bottom, #000 20%, transparent)",
          WebkitMaskImage: "linear-gradient(to bottom, #000 20%, transparent)",
        }}
      />
      <div className="pointer-events-auto relative flex items-center gap-3">
      <button
        type="button"
        aria-label="Back"
        onClick={() => select(null)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full md:hidden"
      >
        <ChevronLeft className="size-6" />
      </button>
      <button type="button" onClick={() => setSheet("info")} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <Avatar personId={person?.id} group={chat.group} size="hd" online={person?.online && !typing} />
        <span className="min-w-0">
          <span className="block truncate text-xl font-semibold">{chat.title}</span>
          <span className={`block truncate text-sm ${typing ? "text-accent" : "text-muted"}`}>{status}</span>
        </span>
      </button>
      <button type="button" aria-label="Voice call" onClick={() => startCall(false)} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-canvas/80 text-accent">
        <Phone className="size-6" />
      </button>
      <button type="button" aria-label="Video call" onClick={() => startCall(true)} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-canvas/80 text-accent">
        <Video className="size-6" />
      </button>
      </div>
    </header>
  );
}

function MessageList({ messages, group, typing }: { messages: Msg[]; group: boolean; typing: boolean }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, typing]);

  const blocks: { key: string; label?: string; msg?: Msg }[] = [];
  let lastDay = "";
  for (const msg of messages) {
    const label = formatDayLabel(msg.at);
    if (label !== lastDay) {
      blocks.push({ key: `d-${msg.id}`, label });
      lastDay = label;
    }
    blocks.push({ key: msg.id, msg });
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-24 pb-3">
      <div className="mx-auto flex max-w-2xl flex-col gap-1">
        {blocks.map((block, i) => {
          if (block.label) {
            return (
              <p key={block.key} className="py-2 text-center text-xs font-medium text-muted">
                {block.label}
              </p>
            );
          }
          const msg = block.msg!;
          const prev = blocks[i - 1]?.msg;
          const mine = msg.authorId === ME;
          const grouped = prev && prev.authorId === msg.authorId;
          return (
            <Bubble key={block.key} msg={msg} mine={mine} grouped={Boolean(grouped)} group={group} />
          );
        })}
        {typing ? <Typing /> : null}
        <div ref={endRef} />
      </div>
    </div>
  );
}

function Bubble({
  msg,
  mine,
  grouped,
  group,
}: {
  msg: Msg;
  mine: boolean;
  grouped: boolean;
  group: boolean;
}) {
  const name = !mine && group ? personById(msg.authorId)?.name : null;
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"} ${grouped ? "" : "mt-2"}`}>
      <div
        className={`max-w-xs px-3 py-2 text-base leading-snug ${
          mine
            ? "k-brand rounded-bubble rounded-br-md"
            : "rounded-bubble rounded-bl-md bg-bubble text-ink"
        }`}
      >
        {name ? <p className="mb-0.5 text-xs font-semibold text-accent">{name}</p> : null}
        {msg.kind === "photo" ? <PhotoCard tint={msg.tint ?? "accent"} /> : null}
        {msg.kind === "voice" ? <VoiceNote mine={mine} label={msg.text} /> : null}
        {msg.kind === "text" ? <p className="whitespace-pre-wrap break-words">{msg.text}</p> : null}
        <p className={`mt-1 flex items-center justify-end gap-1 text-xs ${mine ? "text-ink" : "text-muted"}`}>
          <span>{formatClock(msg.at)}</span>
          {mine ? <Receipt status={msg.status} /> : null}
        </p>
      </div>
    </div>
  );
}

function PhotoCard({ tint }: { tint: Tint }) {
  const src = tint === "ink" ? "/feed/feature-2.jpg" : tint === "stone" ? "/feed/reel-2.jpg" : "/feed/feature-1.jpg";
  return (
    <button type="button" onClick={() => openMedia(src)} className="mb-1 block h-40 w-52 overflow-hidden rounded-2xl">
      <img src={src} alt="" className="size-full object-cover" />
    </button>
  );
}

function MediaViewer() {
  const media = useMedia();
  if (!media) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-4" onClick={closeMedia}>
      <button type="button" aria-label="Close" onClick={closeMedia} className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white">
        <X className="size-6" />
      </button>
      {media.kind === "video" ? (
        <video src={media.src} className="max-h-[92vh] max-w-[92vw]" controls autoPlay playsInline onClick={(event) => event.stopPropagation()} />
      ) : (
        <img src={media.src} alt="" className="max-h-[92vh] max-w-[92vw] object-contain" onClick={(event) => event.stopPropagation()} />
      )}
    </div>
  );
}

function VoiceNote({ mine, label }: { mine: boolean; label: string }) {
  const bars = [2, 3, 4, 2, 3, 4, 3, 2, 4, 3, 2, 3];
  return (
    <div className="flex items-center gap-2 py-1">
      <span className={`inline-flex size-8 items-center justify-center rounded-full ${mine ? "bg-surface text-accent" : "bg-surface text-accent"}`}>
        <Mic className="size-4" />
      </span>
      <span className="flex items-end gap-0.5">
        {bars.map((h, i) => (
          <span
            key={i}
            className={`w-1 rounded-full ${mine ? "bg-ink" : "bg-accent"} ${h === 2 ? "h-2" : h === 3 ? "h-3" : "h-4"}`}
          />
        ))}
      </span>
      <span className="text-xs">{label}</span>
    </div>
  );
}

function Receipt({ status }: { status?: Msg["status"] }) {
  if (status === "read") return <CheckCheck className="size-3.5" />;
  if (status === "delivered") return <CheckCheck className="size-3.5 opacity-70" />;
  return <Check className="size-3.5 opacity-70" />;
}

function TypingDots() {
  return (
    <span className="mt-0.5 inline-flex h-6 w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-[#1c1c1c] px-2.5">
      <span className="k-dot size-1.5 rounded-full bg-white/70" />
      <span className="k-dot k-dot-2 size-1.5 rounded-full bg-white/70" />
      <span className="k-dot k-dot-3 size-1.5 rounded-full bg-white/70" />
    </span>
  );
}

function Typing() {
  return (
    <div className="mt-2 flex justify-start">
      <div className="flex h-9 items-center gap-1 rounded-bubble rounded-bl-md bg-bubble px-3">
        <span className="k-dot size-1.5 rounded-full bg-muted" />
        <span className="k-dot k-dot-2 size-1.5 rounded-full bg-muted" />
        <span className="k-dot k-dot-3 size-1.5 rounded-full bg-muted" />
      </div>
    </div>
  );
}

function Composer() {
  const draft = useMessenger((s) => s.draft);
  const setDraft = useMessenger((s) => s.setDraft);
  const sendText = useMessenger((s) => s.sendText);
  const sendVoice = useMessenger((s) => s.sendVoice);
  const setSheet = useMessenger((s) => s.setSheet);
  const sheet = useMessenger((s) => s.sheet);
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft]);

  const empty = draft.trim().length === 0;

  return (
    <form
      className="flex items-end gap-1 border-t border-line bg-surface px-2 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        sendText();
      }}
    >
      <button
        type="button"
        aria-label="Attach"
        onClick={() => setSheet(sheet === "attach" ? null : "attach")}
        className="inline-flex size-11 items-center justify-center rounded-full text-accent"
      >
        <Plus className="size-6" />
      </button>
      <textarea
        ref={ref}
        rows={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendText();
          }
        }}
        placeholder={t("messageBox")}
        className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl bg-canvas px-4 py-3 text-base leading-snug text-ink outline-none placeholder:text-muted"
      />
      {empty ? (
        <button
          type="button"
          aria-label="Voice message"
          onClick={sendVoice}
          className="k-brand inline-flex size-11 items-center justify-center rounded-full"
        >
          <Mic className="size-5" />
        </button>
      ) : (
        <button
          type="submit"
          aria-label="Send"
          className="k-brand inline-flex size-11 items-center justify-center rounded-full"
        >
          <Send className="size-5" />
        </button>
      )}
    </form>
  );
}

function AttachSheet() {
  const sendPhoto = useMessenger((s) => s.sendPhoto);
  const sendFile = useMessenger((s) => s.sendFile);
  const items: { label: string; tint: Tint; icon: typeof Camera }[] = [
    { label: "Camera", tint: "accent", icon: Camera },
    { label: "Photo", tint: "ink", icon: ImageIcon },
    { label: "File", tint: "stone", icon: FileText },
  ];
  return (
    <div className="absolute inset-x-0 bottom-16 z-10 mx-auto w-full max-w-2xl px-3">
      <div className="rounded-3xl border border-line bg-surface p-2 shadow-sm">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => (item.label === "File" ? sendFile() : sendPhoto(item.tint))}
            className="flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-base font-medium"
          >
            <item.icon className="size-5 text-accent" />
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function InfoSheet() {
  const chats = useMessenger((s) => s.chats);
  const selectedId = useMessenger((s) => s.selectedId);
  const setSheet = useMessenger((s) => s.setSheet);
  const toggleMute = useMessenger((s) => s.toggleMute);
  const chat = chats.find((c) => c.id === selectedId)!;
  const person = chat.group ? undefined : personById(chat.memberIds[0]);

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-surface">
      <header className="flex h-14 items-center gap-2 px-2">
        <button type="button" aria-label="Close" onClick={() => setSheet(null)} className="inline-flex size-11 items-center justify-center rounded-full">
          <X className="size-5" />
        </button>
        <h2 className="text-lg font-semibold">Info</h2>
      </header>
      <div className="flex flex-col items-center gap-3 px-6 pt-6 text-center">
        <Avatar personId={person?.id} group={chat.group} size="lg" online={person?.online} />
        <h3 className="text-2xl font-semibold">{chat.title}</h3>
        <p className="text-sm text-muted">{person?.about ?? "Group chat"}</p>
      </div>
      <button
        type="button"
        onClick={toggleMute}
        className="mx-4 mt-8 flex h-12 items-center gap-3 rounded-2xl bg-canvas px-4 text-base font-medium"
      >
        {chat.muted ? <BellOff className="size-5" /> : <Bell className="size-5" />}
        {chat.muted ? "Unmute notifications" : "Mute notifications"}
      </button>
    </div>
  );
}

function CallOverlay() {
  const call = useMessenger((s) => s.call)!;
  const chats = useMessenger((s) => s.chats);
  const endCall = useMessenger((s) => s.endCall);
  const chat = chats.find((c) => c.id === call.chatId);
  const person = chat && !chat.group ? personById(chat.memberIds[0]) : undefined;
  const started = useRef(call.started);
  const label = useElapsed(started.current);

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-between bg-ink px-6 py-16 text-accent-ink">
      <div className="flex flex-col items-center gap-4 pt-10 text-center">
        <Avatar personId={person?.id} group={chat?.group} size="lg" />
        <h2 className="text-3xl font-semibold">{chat?.title}</h2>
        <p className="text-sm text-canvas">{call.video ? `Video · ${label}` : label}</p>
      </div>
      <button
        type="button"
        aria-label="End call"
        onClick={endCall}
        className="k-brand inline-flex size-16 items-center justify-center rounded-full"
      >
        <PhoneOff className="size-7" />
      </button>
    </div>
  );
}

function useElapsed(started: number) {
  const tick = useMessenger((s) => s.clock);
  useEffect(() => {
    const id = window.setInterval(() => {
      useMessenger.setState({ clock: Date.now() });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const secs = Math.max(0, Math.floor((tick - started) / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function DashboardPage() {
  const tab = useDashTab();
  const made = useMadeKupies();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<MadeKupy | null>(null);

  if (creating || editing) {
    return (
      <NewKupyForm
        initial={editing ?? undefined}
        onCancel={() => { setCreating(false); setEditing(null); }}
        onCreate={(kupy) => {
          if (editing) updateMadeKupy(kupy);
          else addMadeKupy(kupy);
          setCreating(false);
          setEditing(null);
        }}
      />
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pt-16 pb-6">
      {tab === 0 ? (
        <div className="grid grid-cols-5 gap-4">
          {made.map((kupy) => (
            <MadeKupyCard key={kupy.id} kupy={kupy} onEdit={() => setEditing(kupy)} />
          ))}
          <button type="button" onClick={() => setCreating(true)} className="flex aspect-[3/4] flex-col items-center justify-center rounded-2xl border border-line bg-[#141414]">
            <Plus className="size-8" />
            <span className="mt-3 text-sm font-medium">New Clone</span>
          </button>
        </div>
      ) : tab === 1 ? (
        <p className="text-muted">Nothing here yet.</p>
      ) : tab === 2 ? (
        <p className="text-muted">Analytics coming soon.</p>
      ) : (
        <p className="text-muted">Revenue details coming soon.</p>
      )}
    </section>
  );
}

function MadeKupyCard({ kupy, onEdit }: { kupy: MadeKupy; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (menu.current && !menu.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="relative aspect-[3/4]">
      <button type="button" onClick={() => openOwnedKupy(kupy)} className="absolute inset-0 overflow-hidden rounded-2xl bg-[#1a1a1a] text-left">
        {kupy.image ? <img src={kupy.image} alt="" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center bg-[#F5C518]"><Heart className="size-10 fill-white text-white" /></span>}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-10 pb-3">
          <span className="block truncate text-sm font-semibold text-white">{kupy.name}</span>
          <span className="block text-xs text-[#FFC000]">{kupy.age} · {kupy.gender === "man" ? "Man" : "Woman"}</span>
        </span>
      </button>
      <div ref={menu} className="absolute top-2 right-2 z-10">
        <button type="button" aria-label="Options" onClick={() => setOpen((value) => !value)} className="inline-flex size-8 items-center justify-center rounded-full bg-black/55 text-white">
          <MoreHorizontal className="size-4" />
        </button>
        {open ? (
          <div className="absolute top-9 right-0 w-32 overflow-hidden rounded-xl border border-line bg-[#1a1a1a] shadow-lg">
            <button type="button" onClick={() => { setOpen(false); onEdit(); }} className="w-full px-3 py-2.5 text-left text-sm hover:bg-white/5">Edit</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function KupyAvatar({ kupy, size }: { kupy: MadeKupy; size: string }) {
  if (kupy.image) return <img src={kupy.image} alt="" className={`${size} object-cover ${size.includes("rounded-none") ? "" : "rounded-full"}`} />;
  return (
    <span className={`inline-flex items-center justify-center bg-[#F5C518] text-white ${size} ${size.includes("rounded-none") ? "" : "rounded-full"}`}>
      <Heart className="size-8 fill-white" />
    </span>
  );
}

function kupyPresence(name: string) {
  const n = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  if (n % 3 !== 0) return { online: true, label: "Online" };
  const mins = (n % 180) + 8;
  if (mins < 60) return { online: false, label: `Last online ${mins}m ago` };
  if (mins < 180) return { online: false, label: `Last online ${Math.floor(mins / 60)}h ago` };
  return { online: false, label: "Last online yesterday" };
}

function kupyStats(name: string) {
  const n = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return {
    likes: 120 + (n % 900),
    stars: 800 + (n % 6000),
    saves: 4 + (n % 40),
    shares: 6 + (n % 50),
    chats: n % 2 === 0 ? "1.6M" : `${(n % 900) + 20}K`,
  };
}
function KupyPublicProfile({ kupy }: { kupy: MadeKupy }) {
  const tab = useProfileTab();
  const [offer, setOffer] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [short, setShort] = useState(false);
  const balance = useKups();
  const charge = useCharge(kupy.id);
  const labels = ["Tab One", "Tab Two", "Tab Three", "Tab Four"];
  const offers = [
    { title: "Pictures", text: "Photos of them, whenever you ask." },
    { title: "Videos", text: "Clips made for you." },
    { title: "Calls", text: "Talk with them on a call." },
    { title: "Video calls", text: "See them while you talk." },
    { title: "VR sessions", text: "A session with them in VR." },
  ];

  useEffect(() => {
    if (!thanks) return;
    const timer = window.setTimeout(() => setThanks(false), 4000);
    return () => window.clearTimeout(timer);
  }, [thanks]);

  function confirmBuy() {
    if (!buyCharge(kupy.id)) {
      setShort(true);
      return;
    }
    setOffer(false);
    setShort(false);
    setThanks(true);
  }

  return (
    <section className="min-h-0 flex-1 overflow-y-auto bg-surface px-6 py-8 text-ink">
      <div className="mx-auto max-w-3xl rounded-2xl border border-line p-6">
        <div className="flex items-center gap-4">
          {kupy.image ? <img src={kupy.image} alt="" className="size-20 rounded-full object-cover" /> : <span className="inline-flex size-20 items-center justify-center rounded-full bg-[#F5C518]"><Heart className="size-10 fill-white" /></span>}
          <div>
            <p className="text-2xl font-bold">{kupy.name}</p>
            <p className="text-sm text-muted">{kupyPresence(kupy.name).label}</p>
            <p className="text-sm">AI companion</p>
          </div>
        </div>
        <p className="py-4 text-sm">{labels[tab] ?? labels[0]} content</p>
        <div className="mt-2 flex gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {charge != null ? <ChargeBar value={charge} /> : null}
            {charge == null || charge <= 0 ? (
              <button type="button" onClick={() => { setShort(false); setOffer(true); }} className="h-12 rounded-full bg-[#FFC000] text-sm font-semibold text-black">Charge up · 1000 Gold</button>
            ) : null}
          </div>
          <button type="button" onClick={() => openKupyThread(kupy)} className="h-12 flex-1 rounded-full border border-line text-sm font-semibold">Message</button>
        </div>
      </div>
      <div className="mx-auto mt-8 grid max-w-3xl grid-cols-3 gap-4">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="aspect-[4/5] rounded-2xl border border-line bg-surface" />
        ))}
      </div>
      {offer ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6 backdrop-blur-md" onClick={() => setOffer(false)}>
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#161616] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">Unlock {kupy.name}</h2>
                <p className="mt-1 text-sm text-white/50">What you can do with this Clone.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOffer(false)} className="text-white/60 hover:text-white">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-5 flex flex-col gap-2">
              {offers.map((item) => (
                <div key={item.title} className="rounded-2xl border border-white/10 px-4 py-3">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="text-xs text-white/50">{item.text}</p>
                </div>
              ))}
            </div>
            {short ? <p className="mt-4 text-center text-sm text-red-400">You need 1,000 Gold. You have {balance.toLocaleString()}.</p> : null}
            <button type="button" onClick={confirmBuy} className="mt-5 h-12 w-full rounded-full bg-[#FFC000] text-sm font-semibold text-black">
              Charge up · 1000 Gold
            </button>
          </div>
        </div>
      ) : null}
      {thanks ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6 backdrop-blur-md" onClick={() => setThanks(false)}>
          <div className="relative w-full max-w-sm rounded-3xl border border-white/10 bg-[#161616] px-6 py-10 text-center" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Close" onClick={() => setThanks(false)} className="absolute top-4 right-4 text-white/60 hover:text-white">
              <X className="size-5" />
            </button>
            <p className="text-2xl font-bold">Thank you</p>
            <p className="mt-2 text-sm text-white/50">{kupy.name} is unlocked.</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ChargeBar({ value }: { value: number }) {
  return (
    <div className="flex h-12 min-w-0 flex-1 flex-col justify-center rounded-full border border-line px-4">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span>Charge</span>
        <span>{Math.round(value)}% left</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-[#FFC000]" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}
function KupyChatPage({ thread }: { thread: { id: string; name: string; image: string; typing?: boolean; lines: KupyLine[] } }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [attachment, setAttachment] = useState<{ kind: "image" | "video"; url: string } | null>(null);
  const call = useKupyCall();
  const note = useChargeNote();
  const list = useRef<HTMLDivElement>(null);
  const voice = useRef<{ stop: () => void } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const node = list.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [thread.lines.length, thread.typing]);

  useEffect(() => {
    if (!call) return;
    const cost = call === "video" ? 4 : 2;
    const timer = window.setInterval(() => {
      if (!drainCharge(thread.id, cost)) setKupyCall(null);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [call, thread.id]);

  useEffect(() => () => {
    voice.current?.stop();
    setKupyCall(null);
  }, []);

  function send() {
    sendKupyLine(text, attachment ?? undefined);
    setText("");
    setAttachment(null);
  }

  function pickFile(file: File | undefined) {
    if (!file) return;
    const kind = file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "image" : null;
    if (!kind) return;
    setAttachment({ kind, url: URL.createObjectURL(file) });
  }

  function toggleVoice() {
    if (voice.current) {
      voice.current.stop();
      voice.current = null;
      setListening(false);
      return;
    }
    const host = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Ctor = host.SpeechRecognition || host.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      setText(Array.from(event.results).map((row) => row[0].transcript).join(" "));
    };
    rec.onend = () => {
      voice.current = null;
      setListening(false);
    };
    rec.start();
    voice.current = rec;
    setListening(true);
  }

  return (
    <section className="relative flex min-h-0 flex-1 bg-surface">
      <div className="flex min-w-0 flex-1 flex-col">
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {thread.lines.length === 0 ? <p className="pt-10 text-center text-sm text-muted">Say something to {thread.name}.</p> : null}
          <div className="flex flex-col gap-2">
            {thread.lines.map((line) => {
              const lastMine = [...thread.lines].reverse().find((item) => item.mine);
              return (
                <div key={line.id} className={`flex w-fit max-w-[75%] flex-col ${line.mine ? "items-end self-end" : "items-start self-start"}`}>
                  <div className={`w-fit max-w-full rounded-2xl px-3 py-1.5 text-sm break-words ${line.mine ? "bg-[#FFC000] text-black" : "bg-[#1c1c1c]"}`}>
                    {line.media?.kind === "image" ? <img src={line.media.url} alt="" className="mb-1 max-h-64 rounded-xl object-cover" /> : null}
                    {line.media?.kind === "video" ? <video src={line.media.url} controls className="mb-1 max-h-64 w-full rounded-xl" /> : null}
                    {line.text ? line.text : null}
                  </div>
                  {line.mine && line.id === lastMine?.id ? (
                    line.seen ? (
                      thread.image ? <img src={thread.image} alt="" className="mt-1 size-4 rounded-full object-cover" /> : <span className="mt-1 text-[11px] text-muted">Read</span>
                    ) : (
                      <span className="mt-1 text-[11px] text-muted">Sent</span>
                    )
                  ) : null}
                </div>
              );
            })}
            {thread.typing ? (
              <div className="flex justify-start">
                <TypingDots />
              </div>
            ) : null}
          </div>
        </div>
        {note ? <p className="px-4 pb-1 text-center text-xs text-red-400">{note}</p> : null}
        <form
          className="border-t border-line px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {attachment ? (
            <div className="mb-2 flex items-center gap-2">
              {attachment.kind === "image" ? <img src={attachment.url} alt="" className="size-12 rounded-lg object-cover" /> : <video src={attachment.url} className="size-12 rounded-lg object-cover" />}
              <span className="text-xs text-muted">{attachment.kind === "image" ? "Photo ready" : "Video ready"}</span>
              <button type="button" aria-label="Remove attachment" onClick={() => setAttachment(null)} className="ml-auto text-muted">
                <X className="size-4" />
              </button>
            </div>
          ) : null}
          <div className="flex h-12 items-center rounded-full border border-line pl-1 pr-1.5">
            <button type="button" aria-label="Add a photo or video" onClick={() => fileRef.current?.click()} className="inline-flex size-10 shrink-0 items-center justify-center text-ink">
              <Plus className="size-5" />
            </button>
            <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? "Listening…" : `Message ${thread.name}`} className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm outline-none" />
            <button type="button" aria-label="Voice typing" onClick={toggleVoice} className={`inline-flex size-10 shrink-0 items-center justify-center ${listening ? "text-[#FFC000]" : "text-ink"}`}>
              <Mic className="size-5" />
            </button>
            <button type="submit" aria-label="Send" disabled={thread.typing || (!text.trim() && !attachment)} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[#FFC000] text-black disabled:opacity-40">
              <Send className="size-4" />
            </button>
          </div>
        </form>
      </div>
      <KupyChatSide thread={thread} />
      {call ? (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-between bg-[#111] px-6 py-16">
          <div className="flex flex-col items-center gap-4 pt-10 text-center">
            {thread.image ? <img src={thread.image} alt="" className="size-28 rounded-full object-cover" /> : <span className="inline-flex size-28 items-center justify-center rounded-full bg-[#F5C518]"><Heart className="size-12 fill-white" /></span>}
            <h2 className="text-3xl font-semibold">{thread.name}</h2>
            <p className="text-sm text-white/70">{call === "video" ? "Video call" : "Voice call"}</p>
          </div>
          <button type="button" aria-label="End call" onClick={() => setKupyCall(null)} className="inline-flex size-16 items-center justify-center rounded-full bg-red-500 text-white">
            <PhoneOff className="size-7" />
          </button>
        </div>
      ) : null}
    </section>
  );
}

function KupyChatSide({ thread }: { thread: { id: string; name: string; image: string } }) {
  const stats = kupyStats(thread.name);
  const charge = useCharge(thread.id);
  const balance = useKups();
  const [panel, setPanel] = useState<null | "settings" | "detail">(null);
  const [copied, setCopied] = useState(false);
  const [short, setShort] = useState(false);
  const [used, setUsed] = useState("");
  const live = kupyThreads.find((item) => item.id === thread.id);
  const tags = ["Unfiltered", live?.gender === "man" ? "Male" : "Female", "Chat"];

  function copyName() {
    void navigator.clipboard?.writeText(thread.name);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  function buy() {
    if (!buyCharge(thread.id)) setShort(true);
    else {
      setShort(false);
      setUsed("");
    }
  }

  function spend(kind: "picture" | "video" | "vr") {
    const cost = kind === "picture" ? 8 : kind === "video" ? 15 : 20;
    if (!drainCharge(thread.id, cost)) {
      setUsed("Buy a charge first.");
      return;
    }
    setShort(false);
    setUsed(kind === "picture" ? "Picture sent" : kind === "video" ? "Video sent" : "VR session started");
  }

  return (
    <aside className="hidden w-[268px] shrink-0 overflow-y-auto border-l border-line bg-[#141414] px-3 py-5 lg:block">
      <div className="overflow-hidden rounded-2xl bg-[#1c1c1c]">
        {thread.image ? <img src={thread.image} alt="" className="aspect-square w-full object-cover" /> : <span className="flex aspect-square w-full items-center justify-center bg-[#F5C518]"><Heart className="size-16 fill-white" /></span>}
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {[
          { icon: <ThumbsUp className="size-5" />, value: stats.likes },
          { icon: <Star className="size-5" />, value: stats.stars },
          { icon: <Bookmark className="size-5" />, value: stats.saves },
          { icon: <Share className="size-5" />, value: stats.shares },
        ].map((item) => (
          <div key={item.value} className="text-center">
            <span className="flex h-14 items-center justify-center rounded-2xl bg-[#1c1c1c]">{item.icon}</span>
            <span className="mt-1 block text-sm font-semibold">{item.value}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button type="button" onClick={copyName} className="flex items-center gap-2 text-left text-xl font-bold">
            <span className="truncate">{thread.name}</span>
            <Copy className="size-4 shrink-0 text-white/50" />
          </button>
          {copied ? <p className="text-xs text-emerald-400">Copied</p> : null}
          <p className="text-sm text-[#c9a227]">@{thread.name.toLowerCase().replace(/\s+/g, "")}</p>
          <p className="mt-1 text-xs text-muted">{stats.chats} chats</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {tags.map((tag, index) => (
          <span key={tag} className={`rounded-full px-3 py-1 text-xs ${index === 0 ? "bg-[#5b2d6e] text-[#f0b4ff]" : "bg-[#2a2a2a] text-white/80"}`}>{tag}</span>
        ))}
      </div>
      <div className="mt-4">
        {charge != null ? <ChargeBar value={charge} /> : null}
        {charge == null || charge <= 0 ? (
          <button type="button" onClick={buy} className={`${charge != null ? "mt-2" : ""} h-12 w-full rounded-full bg-[#FFC000] text-sm font-semibold text-black`}>Charge up · 1000 Gold</button>
        ) : null}
        {short ? <p className="mt-2 text-center text-xs text-red-400">You need 1,000 Gold. You have {balance.toLocaleString()}.</p> : null}
        {used ? <p className="mt-2 text-center text-xs text-muted">{used}</p> : null}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => spend("picture")} className="h-10 rounded-full border border-line text-xs font-semibold">Picture</button>
        <button type="button" onClick={() => spend("video")} className="h-10 rounded-full border border-line text-xs font-semibold">Video</button>
        <button type="button" onClick={() => spend("vr")} className="h-10 rounded-full border border-line text-xs font-semibold">VR</button>
      </div>
      <div className="mt-4 overflow-hidden rounded-2xl border border-white/10">
        <button type="button" onClick={() => live && focusKupyThread(live.id)} className="flex h-14 w-full items-center px-4 text-left text-base font-semibold">
          Start New Chat
          <ChevronRight className="ml-auto size-5 text-white/40" />
        </button>
        <button type="button" onClick={() => setPanel(panel === "settings" ? null : "settings")} className="flex h-14 w-full items-center border-t border-white/10 px-4 text-left text-base font-semibold">
          Chat Setting
          <ChevronRight className="ml-auto size-5 text-white/40" />
        </button>
        {panel === "settings" ? <p className="border-t border-white/10 px-4 py-3 text-sm text-white/60">Replies stay in this chat. Voice typing uses your microphone.</p> : null}
        <button type="button" onClick={() => setPanel(panel === "detail" ? null : "detail")} className="flex h-14 w-full items-center border-t border-white/10 px-4 text-left text-base font-semibold">
          Character Detail
          <ChevronRight className="ml-auto size-5 text-white/40" />
        </button>
        {panel === "detail" ? <p className="border-t border-white/10 px-4 py-3 text-sm text-white/60">{live ? `${live.age} · ${live.gender === "man" ? "Man" : "Woman"}` : thread.name}</p> : null}
      </div>
      <p className="mt-6 text-sm text-white/45">Memory</p>
      <div className="mt-2 rounded-2xl border border-white/10 px-4 py-3 text-sm text-white/70">
        Remembers the way you talk and what you asked for last time.
      </div>
    </aside>
  );
}

function readKupyPhoto(file: File) {
  return new Promise<string>((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 320;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve("");
        return;
      }
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.src = url;
  });
}

const fieldCls = "mt-1 h-11 w-full rounded-xl border border-line bg-transparent px-3 text-sm text-ink outline-none";
const areaCls = "mt-1 min-h-20 w-full resize-none rounded-xl border border-line bg-transparent px-3 py-2 text-sm text-ink outline-none";
const HUMOR = ["Dark", "Sarcastic", "Dumb", "Mean", "Dry"];
const TRAITS = ["Shy", "Confident", "Playful", "Needy", "Independent"];
const LAUGHS = ["hahaha", "lol", "lmao", "emojis"];
const SPEEDS = [
  { id: "instant", label: "Right away" },
  { id: "fast", label: "Fast" },
  { id: "normal", label: "Normal" },
  { id: "slow", label: "Takes a while" },
];
const TYPING = [
  { id: "formal", label: "Formal" },
  { id: "clean", label: "Clean" },
  { id: "casual", label: "Casual" },
  { id: "messy", label: "Messy" },
];
const LANGS = ["English", "French", "Spanish", "Portuguese", "German", "Italian", "Arabic", "Hindi", "Chinese", "Japanese", "Korean"];
const KNOW = ["Gym", "Money", "Making friends", "Cooking", "Dating"];

function HeartFace({ mood }: { mood: "asking" | "listening" | "saving" | "done" }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = 48;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 1.1;
    const stars = Array.from({ length: 72 }, () => {
      const z = Math.random() * 2 - 1;
      const ring = Math.sqrt(Math.max(0, 1 - z * z));
      const a = Math.random() * Math.PI * 2;
      return {
        x: Math.cos(a) * ring,
        y: Math.sin(a) * ring,
        z,
        size: Math.random() < 0.08 ? 1.35 : Math.random() * 0.7 + 0.28,
        tw: Math.random() * Math.PI * 2,
        tone: Math.random(),
      };
    });
    const dust = Array.from({ length: 36 }, () => {
      const z = Math.random() * 2 - 1;
      const ring = Math.sqrt(Math.max(0, 1 - z * z));
      const a = Math.random() * Math.PI * 2;
      return { x: Math.cos(a) * ring, y: Math.sin(a) * ring, z, s: Math.random() * 0.55 + 0.2, tw: Math.random() * Math.PI * 2 };
    });
    const clouds = [
      { x: 0.42, y: 0.12, z: 0.5, color: "255, 192, 0", alpha: 0.62, scale: 0.58 },
      { x: -0.48, y: 0.22, z: 0.18, color: "255, 168, 16", alpha: 0.34, scale: 0.42 },
      { x: 0.08, y: -0.5, z: 0.32, color: "255, 214, 80", alpha: 0.24, scale: 0.36 },
    ].map((cloud) => {
      const len = Math.hypot(cloud.x, cloud.y, cloud.z) || 1;
      return { ...cloud, x: cloud.x / len, y: cloud.y / len, z: cloud.z / len };
    });
    let raf = 0;
    let glowLevel = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = (now: number) => {
      const time = reduced ? 1.2 : now * 0.0008;
      const talking = moodRef.current === "asking";
      const target = talking ? interviewWordGlow() : 0;
      const ease = target > glowLevel ? 0.32 : 0.18;
      glowLevel += (target - glowLevel) * (reduced ? 0.08 : ease);
      const pulse = glowLevel;
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#090704";
      ctx.fillRect(0, 0, size, size);

      const axis = (spin: number, tilt: number) => {
        const x = Math.sin(spin) * Math.cos(tilt);
        const y = Math.sin(tilt);
        const z = Math.cos(spin) * Math.cos(tilt);
        const len = Math.hypot(x, y, z) || 1;
        return { x: x / len, y: y / len, z: z / len };
      };
      const a1 = axis(time * 0.37, time * 0.21);
      const a2 = axis(time * 0.17 + 1.7, time * 0.29 + 0.8);
      const turn = (p: { x: number; y: number; z: number }, u: { x: number; y: number; z: number }, angle: number) => {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const d = p.x * u.x + p.y * u.y + p.z * u.z;
        const k = 1 - c;
        return {
          x: p.x * c + (u.y * p.z - u.z * p.y) * s + u.x * d * k,
          y: p.y * c + (u.z * p.x - u.x * p.z) * s + u.y * d * k,
          z: p.z * c + (u.x * p.y - u.y * p.x) * s + u.z * d * k,
        };
      };
      const place = (p: { x: number; y: number; z: number }) => turn(turn(p, a1, time * 0.46), a2, time * 0.31);

      for (const cloud of clouds) {
        const p = place(cloud);
        const depth = (p.z + 1) / 2;
        const px = cx + p.x * radius * 0.72;
        const py = cy + p.y * radius * 0.72;
        const glow = ctx.createRadialGradient(px, py, 0, px, py, radius * cloud.scale);
        glow.addColorStop(0, `rgba(${cloud.color}, ${Math.min(1, cloud.alpha * (1 + pulse * 0.45) * (0.35 + depth * 0.75))})`);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, size, size);
      }

      const lit = stars
        .map((star) => ({ star, p: place(star) }))
        .sort((left, right) => left.p.z - right.p.z);
      for (const { star, p } of lit) {
        const depth = (p.z + 1) / 2;
        const x = cx + p.x * radius * 0.9;
        const y = cy + p.y * radius * 0.9;
        const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 2.4 + star.tw));
        ctx.globalAlpha = twinkle * (0.2 + depth * 0.8);
        ctx.fillStyle = star.tone > 0.72 ? "#ffe9a0" : star.tone > 0.4 ? "#ffc000" : "#fff6d4";
        const dot = star.size * (0.55 + depth * 0.7);
        ctx.beginPath();
        ctx.arc(x, y, dot, 0, Math.PI * 2);
        ctx.fill();
        if (star.size > 1.2 && p.z > 0) {
          ctx.globalAlpha = twinkle * 0.22 * depth;
          ctx.beginPath();
          ctx.arc(x, y, dot * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const speck of dust) {
        const p = place(speck);
        const depth = (p.z + 1) / 2;
        const x = cx + p.x * radius * 0.88;
        const y = cy + p.y * radius * 0.88;
        ctx.globalAlpha = (0.18 + 0.35 * (0.5 + 0.5 * Math.sin(time * 3 + speck.tw))) * depth;
        ctx.fillStyle = "#ffe7a3";
        ctx.fillRect(x, y, speck.s, speck.s);
      }
      ctx.globalAlpha = 1;

      const shade = ctx.createRadialGradient(cx, cy, radius * 0.45, cx, cy, radius);
      shade.addColorStop(0, "rgba(0,0,0,0)");
      shade.addColorStop(1, "rgba(0,0,0,0.55)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, size, size);

      if (pulse > 0.01) {
        const light = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
        light.addColorStop(0, `rgba(255, 220, 110, ${0.2 * pulse})`);
        light.addColorStop(0.5, `rgba(255, 192, 0, ${0.08 * pulse})`);
        light.addColorStop(1, "rgba(255, 192, 0, 0)");
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, size, size);
      }

      const sheen = ctx.createRadialGradient(cx - 10, cy - 11, 1, cx - 6, cy - 7, 18);
      sheen.addColorStop(0, "rgba(255, 244, 210, 0.55)");
      sheen.addColorStop(0.35, "rgba(255, 192, 0, 0.12)");
      sheen.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.ellipse(cx - 7, cy - 8, 9, 6, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, radius - 0.4, 0, Math.PI * 2);
      const rim = ctx.createLinearGradient(0, 0, size, size);
      rim.addColorStop(0, "rgba(255, 214, 90, 0.9)");
      rim.addColorStop(0.45, "rgba(255, 192, 0, 0.35)");
      rim.addColorStop(1, "rgba(255, 220, 110, 0.8)");
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.7;
      ctx.stroke();
      if (!reduced) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvasRef} className="size-12 shrink-0 rounded-full shadow-[0_0_8px_rgba(255,192,0,0.22)]" aria-hidden />;
}

function Choice({ on, label, onClick, live }: { on: boolean; label: string; onClick: () => void; live?: boolean }) {
  const tone = on
    ? "border-white bg-white font-semibold text-black"
    : live
      ? "k-ask border-[#FFC000] text-[#FFC000]"
      : "border-line text-muted transition-colors hover:border-white/55 hover:text-white";
  return (
    <button type="button" onClick={onClick} className={`h-9 rounded-full border px-3 text-sm ${tone}`}>
      {label}
    </button>
  );
}

function FormBlock({ title, hint, children, section }: { title: string; hint?: string; children: ReactNode; section: string; live?: boolean }) {
  return (
    <section data-section={section} className="mt-5 rounded-2xl border border-line p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

type InterviewPatch = {
  name?: string;
  age?: number;
  gender?: "man" | "woman";
  adult?: boolean;
  isPublic?: boolean;
  voice?: Partial<CloneVoice>;
};

const ASK = {
  name: "What's your name?",
  age: "How old are you?",
  gender: "Are you a man or a woman?",
  adult: "Do you talk about sex?",
  privacy: "Can anyone find your clone, or only you?",
  languages: "What languages do you speak?",
  from: "Where are you from?",
  background: "What's your background? A short life story.",
  traits: "How do you come across when you text? Shy, confident, playful, needy, or independent.",
  is: "What are five things that are true about you?",
  isNot: "What are five things you are not?",
  humor: "What kind of humor do you have? Dark, sarcastic, dumb, mean, or dry.",
  likes: "What do you like?",
  hates: "What do you hate?",
  job: "What's your job?",
  habits: "What are your habits?",
  hobbies: "What are your hobbies?",
  music: "What music do you like?",
  food: "What food do you like?",
  know: "What do you actually know? Name the topic, then the specific detail.",
  emojis: "Which emojis do you use?",
  emojiWhen: "When do you use emojis?",
  slang: "What slang do you use?",
  typing: "How do you type? Formal, clean, casual, or messy.",
  swears: "Do you swear? If you do, which words?",
  laugh: "How do you laugh? Hahaha, lol, lmao, or emojis.",
  speed: "How fast do you reply? Right away, fast, normal, or slow.",
  ignored: "What do you do if someone ignores you?",
  argue: "How do you argue?",
  limits: "What topics are off limits for you?",
  dirty: "When it gets sexual, do you go straight to it, or do you need a warm-up?",
  sample: "Give me a chat sample. First, what the other person texts. Then, how you would reply.",
  sampleAgain: "Want another sample? First, what the other person texts. Then, how you would reply. Or say done.",
};

const ASK_SECTION: Record<string, string> = {
  name: "basics",
  age: "basics",
  gender: "basics",
  adult: "basics",
  privacy: "basics",
  languages: "language",
  from: "background",
  background: "background",
  traits: "personality",
  is: "who",
  isNot: "who",
  humor: "humor",
  likes: "likes",
  hates: "likes",
  job: "life",
  habits: "life",
  hobbies: "life",
  music: "life",
  food: "life",
  know: "know",
  emojis: "text",
  emojiWhen: "text",
  slang: "text",
  typing: "text",
  swears: "text",
  laugh: "text",
  speed: "pace",
  ignored: "pace",
  argue: "pace",
  limits: "limits",
  dirty: "dirty",
  sample: "samples",
};

const INTERVIEW_STEPS = [
  { id: "name", say: ASK.name },
  { id: "age", say: ASK.age },
  { id: "gender", say: ASK.gender },
  { id: "adult", say: ASK.adult },
  { id: "privacy", say: ASK.privacy },
  { id: "languages", say: ASK.languages },
  { id: "from", say: ASK.from },
  { id: "background", say: ASK.background },
  { id: "traits", say: ASK.traits },
  { id: "is", say: ASK.is },
  { id: "isNot", say: ASK.isNot },
  { id: "humor", say: ASK.humor },
  { id: "likes", say: ASK.likes },
  { id: "hates", say: ASK.hates },
  { id: "job", say: ASK.job },
  { id: "habits", say: ASK.habits },
  { id: "hobbies", say: ASK.hobbies },
  { id: "music", say: ASK.music },
  { id: "food", say: ASK.food },
  { id: "know", say: ASK.know },
  { id: "emojis", say: ASK.emojis },
  { id: "emojiWhen", say: ASK.emojiWhen },
  { id: "slang", say: ASK.slang },
  { id: "typing", say: ASK.typing },
  { id: "swears", say: ASK.swears },
  { id: "laugh", say: ASK.laugh },
  { id: "speed", say: ASK.speed },
  { id: "ignored", say: ASK.ignored },
  { id: "argue", say: ASK.argue },
  { id: "limits", say: ASK.limits },
  { id: "dirty", say: ASK.dirty },
  { id: "sample", say: ASK.sample },
];

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function speechCtor() {
  const host = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return host.SpeechRecognition || host.webkitSpeechRecognition || null;
}

let interviewAudio: HTMLAudioElement | null = null;
let interviewAudioUrl = "";
let interviewSpeaking = false;
let interviewBeats: { at: number; dur: number }[] = [];
const speakingWatchers = new Set<(on: boolean) => void>();
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

function setInterviewSpeaking(on: boolean) {
  if (interviewSpeaking === on) return;
  interviewSpeaking = on;
  speakingWatchers.forEach((notify) => notify(on));
}

function scheduleInterviewWords(text: string, duration: number) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length || !Number.isFinite(duration) || duration < 0.2) {
    interviewBeats = [];
    return;
  }
  const weights = words.map((word) => Math.max(2, word.length));
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const lead = Math.min(0.06, duration * 0.05);
  const usable = Math.max(0.2, duration - lead - 0.04);
  let at = lead;
  interviewBeats = weights.map((weight) => {
    const dur = Math.max(0.14, (weight / total) * usable);
    const beat = { at, dur };
    at += dur;
    return beat;
  });
}

function interviewWordGlow() {
  const audio = interviewAudio;
  if (!interviewSpeaking || !audio || audio.paused || audio.ended || !interviewBeats.length) return 0;
  const time = audio.currentTime;
  let glow = 0;
  for (const beat of interviewBeats) {
    const span = Math.min(0.16, Math.max(0.1, beat.dur * 0.4));
    const dt = time - beat.at;
    if (dt < 0 || dt > span) continue;
    const hump = Math.sin((dt / span) * Math.PI) * 0.52;
    if (hump > glow) glow = hump;
  }
  return glow;
}

function primeInterviewAudio() {
  if (!interviewAudio) interviewAudio = new Audio();
  interviewAudio.src = SILENT_WAV;
  const pending = interviewAudio.play();
  if (pending) void pending.catch(() => {});
}

function stopInterviewVoice() {
  if (interviewAudio) {
    interviewAudio.pause();
    interviewAudio.onended = null;
    interviewAudio.onerror = null;
  }
  if (interviewAudioUrl) {
    URL.revokeObjectURL(interviewAudioUrl);
    interviewAudioUrl = "";
  }
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  interviewBeats = [];
  setInterviewSpeaking(false);
}

function speakLine(text: string, token: { current: number }, mine: number) {
  stopInterviewVoice();
  return new Promise<void>((resolve) => {
    if (token.current !== mine) {
      resolve();
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const words = text.split(/\s+/).filter(Boolean).length;
    const cap = window.setTimeout(finish, Math.min(20000, 2500 + words * 450));
    const controller = new AbortController();
    const watch = window.setInterval(() => {
      if (token.current !== mine) {
        controller.abort();
        stopInterviewVoice();
        window.clearTimeout(cap);
        window.clearInterval(watch);
        finish();
      }
    }, 80);
    void (async () => {
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        });
        if (!res.ok || token.current !== mine) throw new Error("tts");
        const blob = await res.blob();
        if (!blob.size || token.current !== mine) throw new Error("tts");
        const url = URL.createObjectURL(blob);
        interviewAudioUrl = url;
        if (!interviewAudio) interviewAudio = new Audio();
        const audio = interviewAudio;
        audio.src = url;
        audio.onended = () => {
          setInterviewSpeaking(false);
          interviewBeats = [];
          window.clearTimeout(cap);
          window.clearInterval(watch);
          finish();
        };
        audio.onerror = () => {
          setInterviewSpeaking(false);
          interviewBeats = [];
          window.clearTimeout(cap);
          window.clearInterval(watch);
          finish();
        };
        const arm = () => {
          if (token.current === mine && Number.isFinite(audio.duration) && audio.duration > 0) scheduleInterviewWords(text, audio.duration);
        };
        audio.onloadedmetadata = arm;
        await audio.play();
        arm();
        if (token.current === mine) setInterviewSpeaking(true);
      } catch {
        window.clearTimeout(cap);
        window.clearInterval(watch);
        finish();
      }
    })();
  });
}

function splitFive(text: string) {
  const parts = text.split(/\n|(?:\s+and\s+)|,|;|\band\b|\d+[.)]\s*/i).map((part) => part.trim()).filter((part) => part.length > 1);
  return parts.slice(0, 5);
}

function interviewFallback(id: string, text: string): InterviewPatch {
  const clean = text.trim();
  const lower = clean.toLowerCase();
  if (id === "name") return { name: clean.replace(/^(their name is|the name is|it's|its|name is)\s+/i, "").slice(0, 40) };
  if (id === "age") {
    const age = Number(clean.match(/\d{2}/)?.[0]);
    return age >= 18 ? { age: Math.min(99, age) } : {};
  }
  if (id === "gender") {
    if (/\b(man|male|guy|boy|homme)\b/i.test(lower)) return { gender: "man" };
    if (/\b(woman|female|girl|lady|femme)\b/i.test(lower)) return { gender: "woman" };
    return {};
  }
  if (id === "adult") {
    if (/\b(no|non|nope|nah)\b/i.test(lower)) return { adult: false };
    if (/\b(yes|yeah|yep|oui|ouais)\b/i.test(lower)) return { adult: true };
    return {};
  }
  if (id === "privacy") {
    if (/\b(private|privé|prive|only me|just me)\b/i.test(lower)) return { isPublic: false };
    if (/\b(public|anyone|everybody)\b/i.test(lower)) return { isPublic: true };
    return {};
  }
  if (id === "languages") {
    const known = LANGS.filter((lang) => lower.includes(lang.toLowerCase()));
    return { voice: { languages: known.length ? known : [clean.slice(0, 40)] } };
  }
  if (id === "from") return { voice: { from: clean.slice(0, 80) } };
  if (id === "background") return { voice: { background: clean } };
  if (id === "traits") return { voice: { traits: TRAITS.filter((trait) => lower.includes(trait.toLowerCase())) } };
  if (id === "is") return { voice: { is: splitFive(clean) } };
  if (id === "isNot") return { voice: { isNot: splitFive(clean) } };
  if (id === "humor") return { voice: { humor: HUMOR.filter((item) => lower.includes(item.toLowerCase())) } };
  if (id === "likes") return { voice: { likes: clean } };
  if (id === "hates") return { voice: { hates: clean } };
  if (id === "limits") return { voice: { offLimits: clean } };
  if (id === "job") return { voice: { job: clean } };
  if (id === "habits") return { voice: { habits: clean } };
  if (id === "hobbies") return { voice: { hobbies: clean } };
  if (id === "music") return { voice: { music: clean } };
  if (id === "food") return { voice: { food: clean } };
  if (id === "know") return { voice: { knowledge: [{ topic: clean.slice(0, 60), detail: "" }] } };
  if (id === "emojis") return { voice: { emojis: clean.slice(0, 80) } };
  if (id === "emojiWhen") return { voice: { emojiWhen: clean } };
  if (id === "slang") return { voice: { slang: clean } };
  if (id === "typing") {
    const typing = TYPING.find((item) => lower.includes(item.id) || lower.includes(item.label.toLowerCase()))?.id ?? "";
    return typing ? { voice: { typing } } : {};
  }
  if (id === "swears") {
    const no = /\b(no|non|nope|nah|don't|dont|never)\b/i.test(lower);
    return { voice: { swears: !no, swearWords: no ? "" : clean } };
  }
  if (id === "laugh") {
    const laugh = LAUGHS.find((item) => lower.includes(item)) ?? "";
    return laugh ? { voice: { laugh } } : {};
  }
  if (id === "speed") {
    const replySpeed = /\b(right away|instant|immediately)\b/i.test(lower) ? "instant" : /\bfast\b/i.test(lower) ? "fast" : /\bslow\b/i.test(lower) ? "slow" : "normal";
    return { voice: { replySpeed } };
  }
  if (id === "ignored") return { voice: { whenIgnored: clean } };
  if (id === "argue") return { voice: { howArgue: clean } };
  if (id === "dirty") {
    if (/\b(straight|direct|right away)\b/i.test(lower)) return { voice: { dirtyTalk: "straight" } };
    if (/\b(warm|slow|tease)\b/i.test(lower)) return { voice: { dirtyTalk: "warmup" } };
    return {};
  }
  if (id === "sample") {
    const parts = clean.split(/\b(?:then|and then|and i|and they reply|reply)\b/i);
    return { voice: { samples: [{ them: (parts[0] ?? clean).trim().slice(0, 240), me: (parts[1] ?? "").trim().slice(0, 240) }] } };
  }
  return {};
}

function preferInterview(api: InterviewPatch | undefined, local: InterviewPatch): InterviewPatch {
  if (!api) return local;
  const voice = { ...(local.voice ?? {}) } as Record<string, unknown>;
  for (const [key, value] of Object.entries(api.voice ?? {})) {
    if (typeof value === "string" && value.trim()) voice[key] = value.trim();
    else if (typeof value === "boolean") voice[key] = value;
    else if (Array.isArray(value) && value.length) voice[key] = value;
  }
  return {
    name: api.name?.trim() || local.name,
    age: api.age && api.age >= 18 ? api.age : local.age,
    gender: api.gender === "man" || api.gender === "woman" ? api.gender : local.gender,
    adult: typeof api.adult === "boolean" ? api.adult : local.adult,
    isPublic: typeof api.isPublic === "boolean" ? api.isPublic : local.isPublic,
    voice,
  };
}

function VoiceInterview({ adult, onClose, onApply, onFocus, micMuted, onMicMuted }: { adult: boolean; onClose: () => void; onApply: (patch: InterviewPatch) => void; onFocus?: (id: string) => void; micMuted: boolean; onMicMuted: (on: boolean) => void }) {
  const [speaking, setSpeaking] = useState(false);
  const [phase, setPhase] = useState<"asking" | "listening" | "saving" | "done">("asking");
  const [heard, setHeard] = useState("");
  const [unsupported, setUnsupported] = useState(false);
  const [messages, setMessages] = useState<{ from: "ai" | "me"; text: string }[]>([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [muted, setMuted] = useState(micMuted);
  const logRef = useRef<HTMLDivElement>(null);
  const silenceRef = useRef(0);
  const typingRef = useRef(false);
  const skipListen = useRef(false);
  const mutedRef = useRef(micMuted);
  const posted = useRef(new Set<string>());
  mutedRef.current = muted;
  const alive = useRef(true);
  const token = useRef(0);
  const recRef = useRef<SpeechRec | null>(null);
  const heardRef = useRef("");
  const stepRef = useRef(0);
  const samplesRef = useRef(0);
  const adultRef = useRef(adult);
  const ignoreEnd = useRef(false);
  const moving = useRef(false);
  const phaseRef = useRef<"asking" | "listening" | "saving" | "done">("asking");
  const onApplyRef = useRef(onApply);
  const onFocusRef = useRef(onFocus);
  onApplyRef.current = onApply;
  onFocusRef.current = onFocus;
  phaseRef.current = phase;

  useEffect(() => {
    speakingWatchers.add(setSpeaking);
    setSpeaking(interviewSpeaking);
    return () => {
      speakingWatchers.delete(setSpeaking);
    };
  }, []);

  useEffect(() => {
    alive.current = true;
    const start = window.setTimeout(() => {
      if (alive.current) void greet();
    }, 0);
    return () => {
      window.clearTimeout(start);
      alive.current = false;
      token.current += 1;
      window.speechSynthesis?.cancel();
      stopInterviewVoice();
      ignoreEnd.current = true;
      const rec = recRef.current;
      recRef.current = null;
      if (rec) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try { rec.abort(); } catch { /* already stopped */ }
        try { rec.stop(); } catch { /* already stopped */ }
      }
      onFocusRef.current?.("");
    };
  }, []);

  function stopRec() {
    const rec = recRef.current;
    recRef.current = null;
    ignoreEnd.current = true;
    window.clearTimeout(silenceRef.current);
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try { rec.abort(); } catch { /* already stopped */ }
    try { rec.stop(); } catch { /* already stopped */ }
  }

  async function greet() {
    const mine = ++token.current;
    const line = "I'm here to help you fill this in faster.";
    stepRef.current = -1;
    setPhase("asking");
    setTyping(true);
    const pause = 320 + Math.floor(Math.random() * 420);
    await new Promise((resolve) => window.setTimeout(resolve, pause));
    if (!alive.current || token.current !== mine) return;
    setTyping(false);
    setMessages([{ from: "ai", text: line }]);
    await speakLine(line, token, mine);
    if (!alive.current || token.current !== mine) return;
    void run(0);
  }

  async function run(index: number) {
    if (!alive.current) return;
    if (index >= INTERVIEW_STEPS.length) {
      await finish();
      return;
    }
    const question = INTERVIEW_STEPS[index];
    if (question.id === "dirty" && !adultRef.current) {
      stepRef.current = index + 1;
      void run(index + 1);
      return;
    }
    if (posted.current.has(question.id)) return;
    const mine = ++token.current;
    moving.current = false;
    stepRef.current = index;
    setHeard("");
    heardRef.current = "";
    setDraft("");
    typingRef.current = false;
    setPhase("asking");
    setTyping(true);
    const pause = 320 + Math.floor(Math.random() * 420);
    await new Promise((resolve) => window.setTimeout(resolve, pause));
    if (!alive.current || token.current !== mine) return;
    posted.current.add(question.id);
    setTyping(false);
    setMessages((list) => list.some((item) => item.from === "ai" && item.text === question.say) ? list : [...list, { from: "ai", text: question.say }]);
    onFocusRef.current?.(question.id);
    await speakLine(question.say, token, mine);
    if (!alive.current || token.current !== mine || skipListen.current) {
      skipListen.current = false;
      return;
    }
    if (mutedRef.current) {
      setPhase("listening");
      return;
    }
    listen(mine);
  }

  function listen(mine: number) {
    if (mutedRef.current) {
      setPhase("listening");
      return;
    }
    const Ctor = speechCtor();
    if (!Ctor) {
      setUnsupported(true);
      return;
    }
    setPhase("listening");
    const rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      if (mutedRef.current || !alive.current) return;
      const text = Array.from(event.results).map((row) => row[0]?.transcript ?? "").join(" ").trim();
      if (!text) return;
      heardRef.current = text;
      setHeard(text);
      if (!typingRef.current) setDraft(text);
      window.clearTimeout(silenceRef.current);
      silenceRef.current = window.setTimeout(() => {
        if (token.current === mine && !typingRef.current && !mutedRef.current) void finishAnswer(mine);
      }, 800);
    };
    rec.onerror = () => {};
    rec.onend = () => {
      window.clearTimeout(silenceRef.current);
      if (recRef.current === rec) recRef.current = null;
      if (ignoreEnd.current || mutedRef.current || !alive.current) {
        ignoreEnd.current = false;
        return;
      }
      if (!heardRef.current.trim()) {
        setPhase("asking");
        void speakLine("I didn't catch that.", token, mine).then(() => {
          if (alive.current && token.current === mine && !mutedRef.current) listen(mine);
        });
        return;
      }
      void finishAnswer(mine);
    };
    try {
      rec.start();
      recRef.current = rec;
    } catch {
      setUnsupported(true);
    }
  }

  async function finishAnswer(mine: number) {
    if (moving.current || token.current !== mine) return;
    const text = heardRef.current.trim();
    if (!text) return;
    moving.current = true;
    stopRec();
    await take(text, mine);
    moving.current = false;
  }

  async function take(text: string, mine: number) {
    const question = INTERVIEW_STEPS[stepRef.current];
    const doneSample = question.id === "sample" && /^(no|nope|nah|non|done|stop|finished|that's it|thats it|that's all|thats all|no more)\b/i.test(text) && text.split(/\s+/).length < 6;
    if (doneSample) {
      await finish();
      return;
    }
    setPhase("saving");
    setMessages((list) => [...list, { from: "me", text }]);
    setDraft("");
    typingRef.current = false;
    let patch = interviewFallback(question.id, text);
    try {
      const res = await Promise.race([
        fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interview: { question: question.id, transcript: text } }),
        }),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
      ]);
      if (res && res.ok) {
        const data = (await res.json()) as { patch?: InterviewPatch };
        patch = preferInterview(data.patch, patch);
      }
    } catch {
      /* keep the local read of what they said */
    }
    if (!alive.current || token.current !== mine) return;
    if (typeof patch.adult === "boolean") adultRef.current = patch.adult;
    if (question.id === "sample") samplesRef.current += 1;
    onApplyRef.current(patch);
    if (!alive.current || token.current !== mine) return;
    if (question.id === "sample" && samplesRef.current < 10) {
      const again = ASK.sampleAgain;
      setTyping(true);
      const pause = 320 + Math.floor(Math.random() * 420);
      await new Promise((resolve) => window.setTimeout(resolve, pause));
      if (!alive.current || token.current !== mine) return;
      setTyping(false);
      setMessages((list) => list.some((item) => item.from === "ai" && item.text === again) ? list : [...list, { from: "ai", text: again }]);
      setHeard("");
      heardRef.current = "";
      setPhase("asking");
      await speakLine(again, token, mine);
      if (alive.current && token.current === mine && !skipListen.current && !mutedRef.current) listen(mine);
      skipListen.current = false;
      return;
    }
    void run(stepRef.current + 1);
  }

  async function finish() {
    const mine = ++token.current;
    moving.current = false;
    setPhase("done");
    setMessages((list) => [...list, { from: "ai", text: "That's everything. The page is filled in. Change anything you want, then save." }]);
    onFocusRef.current?.("");
    await speakLine("That's everything. I filled in the page. Change anything you want, then save.", token, mine);
  }

  function next() {
    const text = heardRef.current.trim();
    if (text && phaseRef.current === "listening" && !moving.current) {
      void finishAnswer(token.current);
      return;
    }
    moving.current = false;
    const nextIndex = stepRef.current + 1;
    token.current += 1;
    setTyping(false);
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    stopInterviewVoice();
    stopRec();
    void run(nextIndex);
  }

  function hangUp() {
    alive.current = false;
    moving.current = false;
    token.current += 1;
    setTyping(false);
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    stopInterviewVoice();
    stopRec();
    onClose();
  }

  function sendText(text: string) {
    const clean = text.trim();
    if (!clean || moving.current || phaseRef.current === "saving" || phaseRef.current === "done") return;
    skipListen.current = true;
    stopInterviewVoice();
    window.clearTimeout(silenceRef.current);
    stopRec();
    heardRef.current = clean;
    setHeard(clean);
    void finishAnswer(token.current);
  }

  function toggleMute() {
    const on = !mutedRef.current;
    mutedRef.current = on;
    setMuted(on);
    onMicMuted(on);
    window.clearTimeout(silenceRef.current);
    if (on) {
      stopRec();
      return;
    }
    if (!alive.current || phaseRef.current === "done" || phaseRef.current === "saving") return;
    if (phaseRef.current === "asking") skipListen.current = true;
    listen(token.current);
  }

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, heard, typing]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface text-ink">
      <div className="flex items-center gap-3 px-4 pb-2 pt-4">
        <HeartFace mood={speaking ? "asking" : "listening"} />
        <p className="text-lg font-semibold leading-none">Kupy</p>
        <button type="button" onClick={hangUp} className="ml-auto inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm text-ink">
          <PhoneOff className="size-4" />
          Hang up
        </button>
      </div>
      <div ref={logRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div className="flex flex-col gap-2">
          {messages.map((item, index) => (
            <div key={`${item.from}-${index}`} className={`k-msg flex w-fit max-w-[75%] flex-col ${item.from === "me" ? "items-end self-end" : "items-start self-start"}`}>
              <div className={`w-fit max-w-full rounded-2xl px-3 py-1.5 text-sm break-words ${item.from === "me" ? "bg-[#FFC000] text-black" : "bg-[#1c1c1c] text-white"}`}>
                {item.text}
              </div>
            </div>
          ))}
          {typing ? (
            <div className="k-msg flex justify-start">
              <TypingDots />
            </div>
          ) : null}
        </div>
        {unsupported ? <p className="mt-3 text-xs text-muted">This browser can't use the microphone. Type your answer instead.</p> : null}
      </div>
      <div className="flex items-stretch gap-2 px-3 pb-3">
        <button type="button" onClick={toggleMute} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full border border-line text-sm text-ink">
          {muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
          {muted ? "Unmute" : "Mute"}
        </button>
        <button type="button" onClick={next} disabled={phase === "done"} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full border border-line text-sm text-ink disabled:opacity-40">
          <ChevronRight className="size-4" />
          Next
        </button>
      </div>
      <form
        onSubmit={(event) => { event.preventDefault(); sendText(draft); }}
        className="px-3 pb-3"
      >
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-3 pr-4">
          <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M5 12h14M5 17h8" /></svg>
          <input
            value={draft}
            onChange={(event) => { typingRef.current = true; window.clearTimeout(silenceRef.current); setDraft(event.target.value); }}
            placeholder="Send a message"
            disabled={phase === "done"}
            className="h-10 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted disabled:opacity-50"
          />
        </div>
      </form>
    </div>
  );
}

function NewKupyForm({ onCancel, onCreate, initial }: { onCancel: () => void; onCreate: (kupy: MadeKupy) => void; initial?: MadeKupy }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [age, setAge] = useState(String(initial?.age ?? 18));
  const [gender, setGender] = useState<"man" | "woman">(initial?.gender ?? "woman");
  const [adult, setAdult] = useState(initial?.adult ?? false);
  const [isPublic, setIsPublic] = useState(initial?.isPublic ?? true);
  const [image, setImage] = useState(initial?.image ?? "");
  const [voice, setVoice] = useState<CloneVoice>(() => fillVoice(initial?.voice));
  const [langDraft, setLangDraft] = useState("");
  const [interview, setInterview] = useState(false);
  const [callOn, setCallOn] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [callKey, setCallKey] = useState(0);
  const [asked, setAsked] = useState("");
  const formRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef("");
  const closeCall = useRef(0);

  function openCall() {
    primeInterviewAudio();
    window.clearTimeout(closeCall.current);
    setCallKey((n) => n + 1);
    setCallOn(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setInterview(true)));
  }

  function closeCallPanel() {
    setInterview(false);
    setAsked("");
    sectionRef.current = "";
    window.clearTimeout(closeCall.current);
    closeCall.current = window.setTimeout(() => setCallOn(false), 520);
  }

  useEffect(() => {
    if (!asked) return;
    const section = ASK_SECTION[asked];
    if (!section || section === sectionRef.current) return;
    sectionRef.current = section;
    const root = formRef.current;
    const el = root?.querySelector(`[data-section="${section}"]`);
    if (!root || !(el instanceof HTMLElement)) return;
    const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - root.clientHeight / 2 + el.offsetHeight / 2;
    root.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [asked]);

  function box(id: string) {
    return asked === id ? "k-ask" : "";
  }

  function live(section: string) {
    return ASK_SECTION[asked] === section;
  }

  const ageNumber = Number(age);
  const tooYoung = age.trim() !== "" && Number.isFinite(ageNumber) && ageNumber < 18;

  function applyInterview(patch: InterviewPatch) {
    if (patch.name?.trim()) setName(patch.name.trim());
    if (patch.age && patch.age >= 18) setAge(String(Math.min(99, Math.round(patch.age))));
    if (patch.gender) setGender(patch.gender);
    if (typeof patch.adult === "boolean") setAdult(patch.adult);
    if (typeof patch.isPublic === "boolean") setIsPublic(patch.isPublic);
    const bit = patch.voice;
    if (!bit) return;
    setVoice((current) => {
      const next = { ...current };
      const textKeys = ["from", "background", "likes", "hates", "emojis", "emojiWhen", "slang", "swearWords", "whenIgnored", "howArgue", "job", "habits", "hobbies", "music", "food", "offLimits"] as const;
      for (const key of textKeys) {
        const value = bit[key];
        if (typeof value === "string" && value.trim()) next[key] = value.trim();
      }
      if (bit.typing && TYPING.some((item) => item.id === bit.typing)) next.typing = bit.typing;
      if (bit.laugh && LAUGHS.includes(bit.laugh)) next.laugh = bit.laugh;
      if (bit.replySpeed && SPEEDS.some((item) => item.id === bit.replySpeed)) next.replySpeed = bit.replySpeed;
      if (bit.dirtyTalk === "straight" || bit.dirtyTalk === "warmup") next.dirtyTalk = bit.dirtyTalk;
      if (typeof bit.swears === "boolean") next.swears = bit.swears;
      if (bit.humor?.length) next.humor = bit.humor.filter((item) => HUMOR.includes(item));
      if (bit.traits?.length) next.traits = bit.traits.filter((item) => TRAITS.includes(item));
      if (bit.languages?.length) next.languages = bit.languages;
      if (bit.is?.some((item) => item.trim())) next.is = [...bit.is, "", "", "", "", ""].slice(0, 5);
      if (bit.isNot?.some((item) => item.trim())) next.isNot = [...bit.isNot, "", "", "", "", ""].slice(0, 5);
      if (bit.knowledge?.length) {
        next.knowledge = [...current.knowledge, ...bit.knowledge].filter((row) => row.topic.trim() || row.detail.trim()).slice(0, 8);
      }
      if (bit.samples?.length) {
        const kept = current.samples.filter((row) => row.them.trim() || row.me.trim());
        const added = [...kept, ...bit.samples].filter((row) => row.them.trim() || row.me.trim()).slice(0, 10);
        next.samples = added.length ? added : current.samples;
      }
      return next;
    });
  }

  function patch(next: Partial<CloneVoice>) {
    setVoice((current) => ({ ...current, ...next }));
  }

  function toggle(key: "humor" | "traits" | "languages", item: string) {
    setVoice((current) => {
      const list = current[key];
      return { ...current, [key]: list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item] };
    });
  }

  function setSlot(key: "is" | "isNot", index: number, value: string) {
    setVoice((current) => {
      const next = [...current[key]];
      next[index] = value;
      return { ...current, [key]: next };
    });
  }

  function addKnow(topic: string) {
    setVoice((current) => {
      if (topic && current.knowledge.some((row) => row.topic.toLowerCase() === topic.toLowerCase())) return current;
      if (current.knowledge.length >= 8) return current;
      return { ...current, knowledge: [...current.knowledge, { topic, detail: "" }] };
    });
  }

  function save() {
    const voiceOut: CloneVoice = {
      ...voice,
      is: voice.is.map((item) => item.trim()),
      isNot: voice.isNot.map((item) => item.trim()),
      knowledge: voice.knowledge.map((row) => ({ topic: row.topic.trim(), detail: row.detail.trim() })).filter((row) => row.topic || row.detail).slice(0, 8),
      samples: voice.samples.map((row) => ({ them: row.them.trim(), me: row.me.trim() })).filter((row) => row.them || row.me).slice(0, 10),
      languages: voice.languages.length ? voice.languages : ["English"],
    };
    onCreate({
      id: initial?.id ?? `kupy-${Date.now().toString(36)}`,
      name: name.trim(),
      age: Math.max(18, Number(age) || 18),
      gender,
      adult,
      isPublic,
      image,
      voice: voiceOut,
    });
  }

  return (
    <section
      className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden"
      onMouseDown={(event) => {
        if (!interview) return;
        const node = event.target as HTMLElement;
        if (node.closest("[data-section], [data-interview]")) return;
        closeCallPanel();
      }}
    >
      <div ref={formRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto p-6">
      <div className="mb-6 flex items-center gap-3">
        <button type="button" onClick={onCancel} className="flex items-center gap-2 text-sm text-muted">
          <ChevronLeft className="size-5" />
          Back
        </button>
      </div>
      <div className="ml-8 w-full max-w-2xl pb-10">
        <h1 className="text-2xl font-semibold">{initial ? "Edit Clone" : "New Clone"}</h1>
        <p className="mt-1 text-sm text-muted">This is you. Your clone texts the way you do.</p>

        <FormBlock title="Basics" section="basics" live={live("basics")}>
          <label className="flex cursor-pointer items-center gap-4">
            {image ? <img src={image} alt="" className="size-20 rounded-full object-cover" /> : <span className="inline-flex size-20 items-center justify-center rounded-full bg-[#1a1a1a]"><Camera className="size-6 text-muted" /></span>}
            <span className="text-sm font-medium">Profile picture</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void readKupyPhoto(file).then(setImage); }} />
          </label>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-muted">{ASK.name}<input value={name} onChange={(e) => setName(e.target.value)} className={`${fieldCls} ${box("name")}`} /></label>
            <label className="block text-sm text-muted">
              How old are you?
              <input value={age} type="number" onChange={(e) => setAge(e.target.value)} className={`${fieldCls} ${tooYoung ? "border-red-500 text-red-500" : box("age")}`} />
              {tooYoung ? <span className="mt-2 block text-xs leading-snug text-red-400">You can't make your clone younger than eighteen.</span> : null}
            </label>
          </div>
          <div className="mt-4">
          <p className="text-sm text-muted">{ASK.gender}</p>
          <div className="mt-2 flex gap-2">
            {(["woman", "man"] as const).map((option) => (
              <button key={option} type="button" onClick={() => setGender(option)} className={`h-11 flex-1 rounded-full border text-sm font-semibold transition-colors ${gender === option ? "border-white bg-white text-black" : asked === "gender" ? "k-ask border-[#FFC000] text-[#FFC000]" : "border-line text-muted hover:border-white/55 hover:text-white"}`}>
                {option === "woman" ? "Woman" : "Man"}
              </button>
            ))}
          </div>
          </div>
          <div className="mt-3">
          <button type="button" onClick={() => setAdult((v) => !v)} className={`flex h-11 w-full items-center justify-between rounded-xl border px-3 text-sm transition-colors ${asked === "adult" ? "k-ask border-[#FFC000]" : "border-line hover:border-white/55 hover:text-white"}`}>
            <span>{ASK.adult}</span>
            <span className={adult ? "text-white" : "text-muted"}>{adult ? "Yes" : "No"}</span>
          </button>
          </div>
          <div className="mt-3">
          <button type="button" onClick={() => setIsPublic((v) => !v)} className={`flex h-11 w-full items-center justify-between rounded-xl border px-3 text-sm transition-colors ${asked === "privacy" ? "k-ask border-[#FFC000]" : "border-line hover:border-white/55 hover:text-white"}`}>
            <span>{ASK.privacy}</span>
            <span className={isPublic ? "text-white" : "text-muted"}>{isPublic ? "Public" : "Private"}</span>
          </button>
          </div>
        </FormBlock>

        <FormBlock title="Language" section="language" live={live("language")}>
          <div>
          <p className="text-sm text-muted">{ASK.languages}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {LANGS.map((lang) => <Choice key={lang} label={lang} live={asked === "languages"} on={voice.languages.includes(lang)} onClick={() => toggle("languages", lang)} />)}
          </div>
          <div className="mt-3 flex gap-2">
            <input value={langDraft} onChange={(e) => setLangDraft(e.target.value)} placeholder="Add another" className={`h-11 min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 text-sm outline-none ${box("languages")}`} />
            <button type="button" onClick={() => { const next = langDraft.trim(); if (next) toggle("languages", next); setLangDraft(""); }} className={`h-11 rounded-full border px-4 text-sm transition-colors ${asked === "languages" ? "k-ask border-[#FFC000] text-[#FFC000]" : "border-line text-muted hover:border-white/55 hover:text-white"}`}>Add</button>
          </div>
          </div>
        </FormBlock>

        <FormBlock title="Background" section="background" live={live("background")}>
          <label className="block text-sm text-muted">{ASK.from}<input value={voice.from} onChange={(e) => patch({ from: e.target.value })} placeholder="City, country" className={`${fieldCls} ${box("from")}`} /></label>
          <label className="mt-3 block text-sm text-muted">{ASK.background}<textarea value={voice.background} onChange={(e) => patch({ background: e.target.value })} className={`${areaCls} ${box("background")}`} /></label>
        </FormBlock>

        <FormBlock title="Personality" section="personality" live={live("personality")}>
          <div>
          <p className="text-sm text-muted">{ASK.traits}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {TRAITS.map((trait) => <Choice key={trait} label={trait} live={asked === "traits"} on={voice.traits.includes(trait)} onClick={() => toggle("traits", trait)} />)}
          </div>
          </div>
        </FormBlock>

        <FormBlock title="Who you are" section="who" live={live("who")}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted">{ASK.is}</p>
              {voice.is.map((value, index) => (
                <input key={index} value={value} placeholder={`${index + 1}`} onChange={(e) => setSlot("is", index, e.target.value)} className={`h-11 rounded-xl border border-line bg-transparent px-3 text-sm outline-none ${box("is")}`} />
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted">{ASK.isNot}</p>
              {voice.isNot.map((value, index) => (
                <input key={index} value={value} placeholder={`${index + 1}`} onChange={(e) => setSlot("isNot", index, e.target.value)} className={`h-11 rounded-xl border border-line bg-transparent px-3 text-sm outline-none ${box("isNot")}`} />
              ))}
            </div>
          </div>
        </FormBlock>

        <FormBlock title="Humor" section="humor" live={live("humor")}>
          <div>
          <p className="text-sm text-muted">{ASK.humor}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {HUMOR.map((item) => <Choice key={item} label={item} live={asked === "humor"} on={voice.humor.includes(item)} onClick={() => toggle("humor", item)} />)}
          </div>
          </div>
        </FormBlock>

        <FormBlock title="Likes and hates" section="likes" live={live("likes")}>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-sm text-muted">{ASK.likes}<textarea value={voice.likes} onChange={(e) => patch({ likes: e.target.value })} className={`${areaCls} ${box("likes")}`} /></label>
            <label className="block text-sm text-muted">{ASK.hates}<textarea value={voice.hates} onChange={(e) => patch({ hates: e.target.value })} className={`${areaCls} ${box("hates")}`} /></label>
          </div>
        </FormBlock>

        <FormBlock title="Life" section="life" live={live("life")}>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ["job", ASK.job, voice.job],
              ["habits", ASK.habits, voice.habits],
              ["hobbies", ASK.hobbies, voice.hobbies],
              ["music", ASK.music, voice.music],
              ["food", ASK.food, voice.food],
            ] as const).map(([key, label, value]) => (
              <label key={key} className="block text-sm text-muted">{label}<input value={value} onChange={(e) => patch({ [key]: e.target.value })} className={`${fieldCls} ${box(key)}`} /></label>
            ))}
          </div>
        </FormBlock>

        <FormBlock title="What you know" section="know" live={live("know")}>
          <div>
          <p className="text-sm text-muted">{ASK.know}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {KNOW.map((topic) => <Choice key={topic} label={topic} live={asked === "know"} on={voice.knowledge.some((row) => row.topic === topic)} onClick={() => addKnow(topic)} />)}
          </div>
          <div className="mt-3 flex flex-col gap-3">
            {voice.knowledge.map((row, index) => (
              <div key={index} className="rounded-xl border border-line p-3">
                <div className="flex gap-2">
                  <input value={row.topic} placeholder="Topic" onChange={(e) => patch({ knowledge: voice.knowledge.map((item, i) => i === index ? { ...item, topic: e.target.value } : item) })} className={`h-10 min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 text-sm outline-none ${box("know")}`} />
                  <button type="button" onClick={() => patch({ knowledge: voice.knowledge.filter((_, i) => i !== index) })} className="text-xs text-muted">Remove</button>
                </div>
                <textarea value={row.detail} placeholder="The specific thing you know. Example: how to start a small business, not just money." onChange={(e) => patch({ knowledge: voice.knowledge.map((item, i) => i === index ? { ...item, detail: e.target.value } : item) })} className={`${areaCls} ${box("know")}`} />
              </div>
            ))}
            {voice.knowledge.length < 8 ? (
              <button type="button" onClick={() => addKnow("")} className={`h-10 rounded-full border px-4 text-sm transition-colors ${asked === "know" ? "k-ask border-[#FFC000] text-[#FFC000]" : "border-line text-muted hover:border-white/55 hover:text-white"}`}>Add something you know</button>
            ) : null}
          </div>
          </div>
        </FormBlock>

        <FormBlock title="How you text" section="text" live={live("text")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-muted">{ASK.emojis}<input value={voice.emojis} onChange={(e) => patch({ emojis: e.target.value })} placeholder="Or none" className={`${fieldCls} ${box("emojis")}`} /></label>
            <label className="block text-sm text-muted">{ASK.emojiWhen}<input value={voice.emojiWhen} onChange={(e) => patch({ emojiWhen: e.target.value })} placeholder="Only when laughing, never in a fight" className={`${fieldCls} ${box("emojiWhen")}`} /></label>
          </div>
          <label className="mt-3 block text-sm text-muted">{ASK.slang}<input value={voice.slang} onChange={(e) => patch({ slang: e.target.value })} placeholder="Words you actually say" className={`${fieldCls} ${box("slang")}`} /></label>
          <div className="mt-4">
          <p className="text-sm text-muted">{ASK.typing}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {TYPING.map((item) => <Choice key={item.id} label={item.label} live={asked === "typing"} on={voice.typing === item.id} onClick={() => patch({ typing: item.id })} />)}
          </div>
          </div>
          <div className="mt-4">
          <button type="button" onClick={() => patch({ swears: !voice.swears })} className={`flex h-11 w-full items-center justify-between rounded-xl border px-3 text-sm transition-colors ${asked === "swears" ? "k-ask border-[#FFC000]" : "border-line hover:border-white/55 hover:text-white"}`}>
            <span>{ASK.swears}</span>
            <span className={voice.swears ? "text-white" : "text-muted"}>{voice.swears ? "Yes" : "No"}</span>
          </button>
          {voice.swears ? <label className="mt-3 block text-sm text-muted">Which words<input value={voice.swearWords} onChange={(e) => patch({ swearWords: e.target.value })} className={`${fieldCls} ${box("swears")}`} /></label> : null}
          </div>
          <div className="mt-4">
          <p className="text-sm text-muted">{ASK.laugh}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {LAUGHS.map((item) => <Choice key={item} label={item} live={asked === "laugh"} on={voice.laugh === item} onClick={() => patch({ laugh: item })} />)}
          </div>
          </div>
        </FormBlock>

        <FormBlock title="Pace" section="pace" live={live("pace")}>
          <div>
          <p className="text-sm text-muted">{ASK.speed}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SPEEDS.map((item) => <Choice key={item.id} label={item.label} live={asked === "speed"} on={voice.replySpeed === item.id} onClick={() => patch({ replySpeed: item.id })} />)}
          </div>
          </div>
          <label className="mt-3 block text-sm text-muted">{ASK.ignored}<textarea value={voice.whenIgnored} onChange={(e) => patch({ whenIgnored: e.target.value })} className={`${areaCls} ${box("ignored")}`} /></label>
          <label className="mt-3 block text-sm text-muted">{ASK.argue}<textarea value={voice.howArgue} onChange={(e) => patch({ howArgue: e.target.value })} className={`${areaCls} ${box("argue")}`} /></label>
        </FormBlock>

        <FormBlock title="Off limits" section="limits" live={live("limits")}>
          <label className="block text-sm text-muted">{ASK.limits}<textarea value={voice.offLimits} onChange={(e) => patch({ offLimits: e.target.value })} className={`${areaCls} ${box("limits")}`} /></label>
        </FormBlock>

        <FormBlock title="Dirty talk" section="dirty" live={live("dirty")}>
          <div>
          <p className="text-sm text-muted">{ASK.dirty}</p>
          <div className="mt-2 flex gap-2">
            <Choice label="Straight to it" live={asked === "dirty"} on={voice.dirtyTalk === "straight"} onClick={() => patch({ dirtyTalk: "straight" })} />
            <Choice label="Needs a warm-up" live={asked === "dirty"} on={voice.dirtyTalk === "warmup"} onClick={() => patch({ dirtyTalk: "warmup" })} />
          </div>
          </div>
        </FormBlock>

        <FormBlock title="Chat samples" section="samples" live={live("samples")}>
          <div>
          <p className="mb-3 text-sm text-muted">{ASK.sample}</p>
          <div className="flex flex-col gap-3">
            {voice.samples.map((sample, index) => (
              <div key={index} className="rounded-xl border border-line p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-medium text-muted">Sample {index + 1}</p>
                  {voice.samples.length > 1 ? (
                    <button type="button" onClick={() => patch({ samples: voice.samples.filter((_, i) => i !== index) })} className="text-xs text-muted">Remove</button>
                  ) : null}
                </div>
                <label className="block text-xs text-muted">What they text<textarea value={sample.them} onChange={(e) => patch({ samples: voice.samples.map((row, i) => i === index ? { ...row, them: e.target.value } : row) })} className={`${areaCls} ${box("sample")}`} /></label>
                <label className="mt-2 block text-xs text-muted">How you reply<textarea value={sample.me} onChange={(e) => patch({ samples: voice.samples.map((row, i) => i === index ? { ...row, me: e.target.value } : row) })} className={`${areaCls} ${box("sample")}`} /></label>
              </div>
            ))}
            {voice.samples.length < 10 ? (
              <button type="button" onClick={() => patch({ samples: [...voice.samples, { them: "", me: "" }] })} className={`h-10 rounded-full border px-4 text-sm transition-colors ${asked === "sample" ? "k-ask border-[#FFC000] text-[#FFC000]" : "border-line text-muted hover:border-white/55 hover:text-white"}`}>Add a sample</button>
            ) : null}
          </div>
          </div>
        </FormBlock>

        <div className="mt-8 flex">
          <button type="button" disabled={!name.trim() || Number(age) < 18} onClick={save} className="h-10 rounded-full bg-[#FFC000] px-6 text-sm font-semibold text-black transition-colors hover:bg-[#ffd24a] disabled:opacity-40">
            {initial ? "Save" : "Create"}
          </button>
        </div>
      </div>
      </div>
      <aside className="relative h-full w-[444px] shrink-0">
        <div
          data-interview
          className={`absolute right-3 left-3 flex flex-col overflow-hidden rounded-2xl border bg-surface transition-[top,height,border-color] duration-500 ease-in-out ${interview ? "top-3 h-[calc(100%-1.5rem)] border-line" : "top-[calc(50%-8.75rem)] h-[17.5rem] border-[#FFC000]"}`}
        >
          <button type="button" onClick={openCall} className={`absolute inset-0 flex flex-col justify-center px-6 text-left transition-opacity duration-300 ${callOn ? "pointer-events-none opacity-0" : "opacity-100"}`}>
            <p className="text-lg font-semibold">Start voice interview</p>
            <p className="mt-2 text-sm text-muted">Takes five minutes, very simple.</p>
            <p className="mt-3 text-sm leading-relaxed">Talk, and the whole form fills itself. You won't have to type any of it.</p>
          </button>
          <div className={`flex h-full min-h-0 flex-col transition-opacity duration-300 ${callOn ? "opacity-100" : "pointer-events-none opacity-0"}`}>
            {callOn ? (
              <VoiceInterview
                key={callKey}
                adult={adult}
                micMuted={micMuted}
                onMicMuted={setMicMuted}
                onClose={closeCallPanel}
                onApply={applyInterview}
                onFocus={setAsked}
              />
            ) : null}
          </div>
        </div>
      </aside>
    </section>
  );
}

function ImageCropper({ src, onSave, onCancel }: { src: string; onSave: (cropped: string) => void; onCancel: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [start, setStart] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => { imgRef.current = img; draw(); };
    img.src = src;
  }, [src]);

  useEffect(() => { draw(); }, [zoom, pos]);

  function draw() {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = 200;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
    const scale = Math.max(size / img.width, size / img.height) * zoom;
    const w = img.width * scale;
    const h = img.height * scale;
    const x = (size - w) / 2 + pos.x;
    const y = (size - h) / 2 + pos.y;
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
  }

  function handleMouseDown(e: React.MouseEvent) {
    setDragging(true);
    setStart({ x: e.clientX - pos.x, y: e.clientY - pos.y });
  }
  function handleMouseMove(e: React.MouseEvent) {
    if (!dragging) return;
    setPos({ x: e.clientX - start.x, y: e.clientY - start.y });
  }
  function handleMouseUp() { setDragging(false); }

  function save() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onSave(canvas.toDataURL("image/jpeg", 0.9));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div className="rounded-2xl bg-surface p-6">
        <p className="mb-4 text-center text-lg font-semibold">Center your photo</p>
        <canvas
          ref={canvasRef}
          className="mx-auto cursor-move rounded-full border-2 border-line"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />
        <div className="mt-4 flex items-center gap-3">
          <span className="text-sm text-muted">Zoom</span>
          <input type="range" min="1" max="3" step="0.1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1" />
        </div>
        <div className="mt-4 flex gap-3">
          <button type="button" onClick={onCancel} className="flex-1 rounded-full border border-line py-2 text-sm">Cancel</button>
          <button type="button" onClick={save} className="flex-1 rounded-full bg-[#FFC000] py-2 text-sm font-semibold text-black">Apply</button>
        </div>
      </div>
    </div>
  );
}
