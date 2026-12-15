import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Bell, Bookmark, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, CreditCard, Eye, EyeOff, Image as ImageIcon, Languages, LayoutGrid, Loader2, Lock, LogOut, Mail, Moon, Paintbrush, Pencil, Play, QrCode, Search, Settings, Shield, Sparkles, Sun, User, X, BadgeCheck } from "lucide-react";
import { authClient, authEnabled, signOut } from "@/lib/auth/client";
import { getBalance, getPacks, buyPack } from "@/lib/auth/kups";
import { getAccountCreatedAt } from "@/lib/auth/created-at";
import { adminEmail } from "@/lib/auth/admins";
import { confirmSignup, startSignup } from "@/lib/auth/pending-signup";
import { checkSignupTaken } from "@/lib/auth/signup-check";
import { changeAccountEmail } from "@/lib/auth/change-email";
import { ProfileQr, profileLink, FollowList } from "./friends";
import { loadMyCounts } from "@/lib/auth/friends";
import { checkCurrentPassword } from "@/lib/auth/check-password";
import { getPaymentMethod, savePaymentMethod, type SavedCard } from "@/lib/auth/payment";
import { confirmPasswordCode, requestPasswordCode, saveNewPassword } from "@/lib/auth/reset-password";
import { SignInGate } from "@/lib/auth/gates";
import { hasGateSessionMarker } from "@/lib/auth/gate-session-marker";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { languages, text, useI18n } from "@/lib/i18n";
import { setLeaveGuard, stayOnAccount, useMessenger } from "@/lib/messenger/store";
import { getAppColor, getTheme, setAppColor, setTheme, subscribeTheme, type AppColor } from "@/lib/theme";
import { useLibrary } from "@/lib/collections";
import { openMedia } from "@/lib/viewer";

const subscribeNothing = () => () => {};

const CREATOR_KEY = "kupidz-creator";
const CREATOR_MOVED = "kupidz-creator-moved";
const creatorListeners = new Set<() => void>();
let creatorOn = false;

function readCreatorFlag() {
  try {
    return window.localStorage.getItem(CREATOR_KEY) === "1";
  } catch {
    return false;
  }
}

creatorOn = typeof window !== "undefined" && readCreatorFlag();

export function isCreatorAccount() {
  return creatorOn;
}

export function applyCreatorFlag(on: boolean) {
  if (creatorOn === on) return;
  creatorOn = on;
  try {
    window.localStorage.setItem(CREATOR_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
  creatorListeners.forEach((listener) => listener());
}

export async function setCreatorAccount(on: boolean) {
  applyCreatorFlag(on);
  if (!authEnabled) return;
  const { error } = await authClient.updateUser({ creator: on });
  if (!error && on) {
    try {
      window.localStorage.setItem(CREATOR_MOVED, "1");
    } catch {
      /* ignore */
    }
  }
}

export function subscribeCreator(listener: () => void) {
  creatorListeners.add(listener);
  return () => creatorListeners.delete(listener);
}

export function AccountPanel({ tab }: { tab?: "kupies" | "likes" | "saved" | "stats" }) {
  const { isPending } = useCurrentUserState();
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!isPending) setSeen(true);
  }, [isPending]);
  const showForm = seen || !isPending;
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {showForm ? (
          <SignInGate fallback={<div className="px-4 py-6"><SignInCard /></div>}>
            <AccountProfile tab={tab} />
          </SignInGate>
        ) : (
          <div className="mx-auto mt-6 h-80 w-full max-w-lg animate-pulse rounded-3xl bg-surface" />
        )}
      </div>
    </section>
  );
}

export function SettingsScreen() {
  const { isPending } = useCurrentUserState();
  const start = useMessenger((s) => s.settingsStart);
  const pulse = useMessenger((s) => s.settingsPulse);
  const setNav = useMessenger((s) => s.setNav);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!isPending) setSeen(true);
  }, [isPending]);
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {seen || !isPending ? (
          <SignInGate fallback={<div className="px-4 py-6"><SignInCard /></div>}>
            <AccountSettings key={`${pulse}-${start}`} start={start} onBack={() => setNav("account")} />
          </SignInGate>
        ) : (
          <div className="mx-auto mt-6 h-80 w-full max-w-lg animate-pulse rounded-3xl bg-surface" />
        )}
      </div>
    </section>
  );
}

function getLevel() {
  try {
    const xp = Number(localStorage.getItem("kupidz-xp") || 0);
    return Math.floor(xp / 100) + 1;
  } catch {
    return 1;
  }
}

function AccountProfile({ tab }: { tab?: "kupies" | "likes" | "saved" | "stats" }) {
  const openProfileSettings = useMessenger((s) => s.openProfileSettings);
  const { user } = useCurrentUserState();
  const { t } = useI18n();
  const creator = useSyncExternalStore(subscribeCreator, isCreatorAccount, () => false);
  const photo = "/default-avatar.png";
  const [instagram] = useState("");
  const [youtube] = useState("");
  const [twitter] = useState("");
  const createdPosts: { id: string; url: string; kind: "image" | "video"; views: string; paid?: boolean; repost?: boolean }[] = [];
  const [copied, setCopied] = useState(false);
  const [followingCount, setFollowingCount] = useState(0);
  const [followersCount, setFollowersCount] = useState(0);
  const accountTab = tab || "kupies";
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [list, setList] = useState<null | "followers" | "following">(null);
  const [createdKupies, setCreatedKupies] = useState<{ id: string; name: string; age: number; gender: string }[]>([]);
  const accountsRef = useRef<HTMLDivElement>(null);
  const [savedAccounts, setSavedAccounts] = useState<{ id: string; name: string; username: string; image: string | null }[]>([]);
  const shown = createdPosts;

  useEffect(() => {
    if (!user?.id || !user.username) return;
    const next = {
      id: user.id,
      name: user.displayName || user.username,
      username: user.username,
      image: user.profileImageUrl || null,
    };
    let list: typeof savedAccounts = [];
    try {
      const raw = window.localStorage.getItem("kupidz-accounts");
      list = raw ? (JSON.parse(raw) as typeof savedAccounts) : [];
    } catch {
      list = [];
    }
    const merged = [next, ...list.filter((item) => item.id !== next.id)].slice(0, 6);
    window.localStorage.setItem("kupidz-accounts", JSON.stringify(merged));
    setSavedAccounts(merged);
  }, [user?.id, user?.username, user?.displayName, user?.profileImageUrl]);

  useEffect(() => {
    if (!accountsOpen) return;
    function onPointer(event: PointerEvent) {
      if (!accountsRef.current?.contains(event.target as Node)) setAccountsOpen(false);
    }
    document.addEventListener("pointerdown", onPointer, true);
    return () => document.removeEventListener("pointerdown", onPointer, true);
  }, [accountsOpen]);

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    void loadMyCounts()
      .then((counts) => {
        if (!alive) return;
        setFollowingCount(counts.following);
        setFollowersCount(counts.followers);
      })
      .catch(() => undefined);
    const timer = window.setInterval(() => {
      void loadMyCounts()
        .then((counts) => {
          if (!alive) return;
          setFollowingCount(counts.following);
          setFollowersCount(counts.followers);
        })
        .catch(() => undefined);
    }, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setCreatedKupies([]);
      return;
    }
    try {
      const raw = localStorage.getItem(`kupidz-created-${user.id}`);
      setCreatedKupies(raw ? JSON.parse(raw) : []);
    } catch {
      setCreatedKupies([]);
    }
  }, [user?.id]);

  if (list && user?.id) {
    return <FollowList userId={user.id} username={user.username || ""} kind={list} followers={followersCount} following={followingCount} onClose={() => setList(null)} />;
  }

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <div className="mx-auto hidden w-full max-w-6xl justify-end gap-8 p-6 md:flex">
        <div className="min-w-0 flex-1">
          {accountTab === "kupies" ? (
            <div className="flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none]">
              {createdKupies.map((kupy) => (
                <div key={kupy.id} className="w-40 shrink-0 overflow-hidden rounded-2xl border border-line bg-surface">
                  <div className="aspect-[4/5] bg-zinc-800">
                    <img src="/default-avatar.png" alt="" className="size-full object-cover" />
                  </div>
                  <div className="p-3">
                    <p className="font-semibold">{kupy.name}</p>
                    <p className="text-sm text-muted">{kupy.age} · {kupy.gender}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : accountTab === "likes" ? (
            <p className="text-sm text-muted">No likes yet</p>
          ) : accountTab === "saved" ? (
            <p className="text-sm text-muted">No saved items</p>
          ) : (
            <div className="space-y-4">
              <p className="text-lg font-semibold">Stats</p>
              <p className="text-sm text-muted">Followers: {followersCount}</p>
              <p className="text-sm text-muted">Following: {followingCount}</p>
            </div>
          )}
        </div>
        <div className="ml-auto -mr-2 mt-4 w-80 shrink-0 self-start rounded-2xl border border-line bg-surface p-3 pb-80 text-center">
          <img src={photo} alt="" className="mx-auto size-24 rounded-full object-cover" />
          <p className="mt-2 text-sm font-semibold text-[#FFC000]">Level {getLevel()}</p>
          <p className="mt-2 text-lg font-bold">{user?.displayName || "Admin"} {typeof window !== "undefined" && (window as unknown as { subscribed?: string }).subscribed ? <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs text-black">{(window as unknown as { subscribed: string }).subscribed}</span> : null}</p>
          <p className="text-sm text-muted">@{user?.username || "admin"}</p>
          <p className="mt-2 text-sm">{user?.bio || "Official profile"}</p>
          <div className="mt-2 space-y-1 text-left text-sm text-muted">
            <p>Active now</p>
            <p>Joined Oct 2026</p>
          </div>
          <div className="mt-2 flex justify-around border-t border-line pt-2">
            <div><p className="text-lg font-semibold">{followersCount}</p><p className="text-xs text-muted">Followers</p></div>
            <div><p className="text-lg font-semibold">{followingCount}</p><p className="text-xs text-muted">Following</p></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileStat({ value, label, onClick }: { value: string; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="text-[17px] font-bold leading-none md:text-lg">{value}</span>
      <span className="text-[13px] text-muted">{label}</span>
    </button>
  );
}

function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local.slice(0, 1)}•••@${domain}`;
  const head = local.slice(0, 2);
  const tail = local.length > 5 ? local.slice(-2) : "";
  return `${head}${"•".repeat(Math.max(3, local.length - head.length - tail.length))}${tail}@${domain}`;
}

function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "";
  return `••• ••• ${digits.slice(-4)}`;
}

function AccountRow({
  label,
  value,
  open,
  onToggle,
  children,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <button type="button" onClick={onToggle} className="flex h-14 w-full items-center gap-3 px-4 text-left">
        <span className="shrink-0 text-base font-medium">{label}</span>
        <span className="ml-auto truncate text-sm text-muted">{value}</span>
        <ChevronDown className={`size-5 shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? <div className="border-t border-line px-4 py-3">{children}</div> : null}
    </div>
  );
}

function AccountSettings({ start, onBack }: { start: "menu" | "profile"; onBack: () => void }) {
  const { user } = useCurrentUserState();
  const gateSession = useSyncExternalStore(subscribeNothing, hasGateSessionMarker, () => false);
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.primaryEmail ?? "");
  const [emailNote, setEmailNote] = useState("");
  const [handleStatus, setHandleStatus] = useState<"idle" | "wait" | "taken" | "free" | "short">("idle");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [location, setLocation] = useState("");
  const [instagram, setInstagram] = useState("");
  const [youtube, setYoutube] = useState("");
  const [twitter, setTwitter] = useState("");
  const [addingSocial, setAddingSocial] = useState(false);
  const [socialType, setSocialType] = useState("instagram");
  const [socialInput, setSocialInput] = useState("");
  const [bioNote, setBioNote] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneSent, setPhoneSent] = useState(false);
  const [photoNote, setPhotoNote] = useState("");
  const [crop, setCrop] = useState<{ url: string; width: number; height: number; scale: number; x: number; y: number } | null>(null);
  const [nameNote, setNameNote] = useState("");
  const [userNote, setUserNote] = useState("");
  const [passNote, setPassNote] = useState("");
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [logoutNote, setLogoutNote] = useState("");

  useEffect(() => {
    if (!user?.id) return;
    void getAccountCreatedAt().then(setCreatedAt).catch(() => undefined);
  }, [user?.id]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNew, setConfirmNew] = useState("");
  const [openAccount, setOpenAccount] = useState<null | "email" | "phone" | "password">(null);
  const [passwordOk, setPasswordOk] = useState(false);
  const [checkingPass, setCheckingPass] = useState(false);
  const [busy, setBusy] = useState<"name" | "user" | "bio" | "photo" | "profile" | "email" | "pass" | "out" | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const { t } = useI18n();
  const [pane, setPane] = useState<"menu" | "account" | "profile" | "likes" | "purchases" | "support" | "language" | "display" | "payment" | "push" | "qr" | "security" | "subscription">(start);
  const menuRef = useRef<HTMLDivElement>(null);
  const [marker, setMarker] = useState(-1);
  useLayoutEffect(() => {
    const node = menuRef.current?.querySelector<HTMLElement>("[data-on='true']");
    setMarker(node ? node.offsetTop : -1);
  }, [pane]);
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmCreator, setConfirmCreator] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [creator, setCreator] = useState(false);
  const [purchaseTab, setPurchaseTab] = useState<"all" | "pictures" | "videos">("all");

  useEffect(() => {
    const trimmed = username.replace(/@/g, "").trim();
    if (!trimmed || trimmed.toLowerCase() === (user?.username ?? "").toLowerCase()) {
      setHandleStatus("idle");
      return;
    }
    setHandleStatus("wait");
    let alive = true;
    const timer = window.setTimeout(() => {
      if (trimmed.length < 3) {
        if (alive) setHandleStatus("short");
        return;
      }
      void checkSignupTaken({ data: { email: "", name: trimmed } })
        .then((result) => {
          if (!alive) return;
          setHandleStatus(result.usernameTaken ? "taken" : "free");
        })
        .catch(() => {
          if (alive) setHandleStatus("idle");
        });
    }, 1500);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [username, user?.username]);

  useEffect(() => {
    setCreator(isCreatorAccount());
  }, []);

  useEffect(() => {
    if (openAccount !== "password") return;
    setPasswordOk(false);
    if (!currentPassword) {
      setCheckingPass(false);
      return;
    }
    setCheckingPass(true);
    let alive = true;
    const timer = window.setTimeout(() => {
      void checkCurrentPassword({ data: { password: currentPassword } })
        .then((result) => {
          if (!alive) return;
          setPasswordOk(result.ok);
          setCheckingPass(false);
          setPassNote(result.ok ? "" : t("wrongPassword"));
        })
        .catch(() => {
          if (!alive) return;
          setPasswordOk(false);
          setCheckingPass(false);
        });
    }, 700);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [currentPassword, openAccount, t]);

  useEffect(() => {
    if (pane !== "profile") setSavedFlash(false);
  }, [pane]);

  useEffect(() => {
    setDisplayName(user?.displayName ?? "");
    setUsername(user?.username ?? "");
    setBio(user?.bio ?? "");
    setEmail(user?.primaryEmail ?? "");
  }, [user?.displayName, user?.username, user?.bio, user?.primaryEmail]);

  async function saveDisplayName(e: FormEvent) {
    e.preventDefault();
    const next = displayName.trim();
    if (next.length < 1) {
      setNameNote("Add a name.");
      return;
    }
    setBusy("name");
    setNameNote("");
    const { error } = await authClient.updateUser({ displayName: next });
    setBusy(null);
    setNameNote(error?.message ?? "Name saved.");
  }

  async function saveEmail(e: FormEvent) {
    e.preventDefault();
    const next = email.trim().toLowerCase();
    if (!next.includes("@")) {
      setEmailNote(t("emailInvalid"));
      return;
    }
    setBusy("email");
    setEmailNote("");
    const saved = await changeAccountEmail({ data: { email: next } });
    setBusy(null);
    if (!saved.ok) {
      setEmailNote(saved.reason === "taken" ? t("emailTaken") : t("couldNotSignIn"));
      return;
    }
    setEmail(next);
    setEmailNote(t("emailSaved"));
    try {
      await authClient.getSession();
    } catch {
      /* the next load reads the new email */
    }
  }

  async function saveBio(e: FormEvent) {
    e.preventDefault();
    const next = bio.trim();
    setBusy("bio");
    setBioNote("");
    const { error } = await authClient.updateUser({ bio: next });
    setBusy(null);
    setBio(next);
    setBioNote(error?.message ?? "Bio saved.");
  }

  async function saveCrop() {
    if (!crop) return;
    try {
      const image = await cropJpeg(crop);
      URL.revokeObjectURL(crop.url);
      setCrop(null);
      setPendingPhoto(image);
      setSavedFlash(false);
      setPhotoNote("");
    } catch (err) {
      setPhotoNote(err instanceof Error ? err.message : "Could not use that photo.");
    }
  }

  async function saveProfile() {
    setBusy("profile");
    setNameNote("");
    setUserNote("");
    setBioNote("");
    setPhotoNote("");
    let failed = false;
    if (pendingPhoto) {
      const { error } = await authClient.updateUser({ image: pendingPhoto });
      if (error) {
        failed = true;
        setPhotoNote(error.message || "Could not use that photo.");
      } else setPendingPhoto(null);
    }
    if (displayName.trim() !== (user?.displayName ?? "")) {
      const { error } = await authClient.updateUser({ displayName: displayName.trim() });
      if (error) {
        failed = true;
        setNameNote(error.message || "Could not save your name.");
      }
    }
    const nextName = username.replace(/@/g, "").trim();
    if (nextName !== (user?.username ?? "")) {
      if (nextName.length < 3) {
        failed = true;
        setUserNote(t("usernameShort"));
      } else if (handleStatus === "taken") {
        failed = true;
        setUserNote(t("usernameTaken"));
      } else {
        const { error } = await authClient.updateUser({ name: nextName });
        if (error) {
          failed = true;
          setUserNote(error.message || "Username is already taken.");
        }
      }
    }
    if (bio.trim() !== (user?.bio ?? "")) {
      const { error } = await authClient.updateUser({ bio: bio.trim() });
      if (error) {
        failed = true;
        setBioNote(error.message || "Could not save your bio.");
      }
    }
    setBusy(null);
    if (!failed) setSavedFlash(true);
    return !failed;
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmNew) {
      setPassNote(t("passwordsDontMatch"));
      return;
    }
    if (newPassword.length < 8) {
      setPassNote("New password needs 8 characters.");
      return;
    }
    setBusy("pass");
    setPassNote("");
    const { error } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: false,
    });
    setBusy(null);
    if (error) {
      setPassNote(error.message || "Could not change the password.");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmNew("");
    setPasswordOk(false);
    setOpenAccount(null);
    setPassNote("Password updated.");
  }

  const title =
    pane === "profile"
      ? t("editProfile")
      : pane === "account"
        ? "Account and security"
        : pane === "likes"
          ? t("activity")
          : pane === "purchases"
            ? t("purchases")
            : pane === "payment"
              ? t("paymentMethod")
              : pane === "security"
                ? t("security")
              : pane === "support"
              ? t("support")
              : pane === "qr"
                ? t("qrCode")
              : pane === "display"
                ? "Preferences"
              : pane === "push"
                ? t("pushNotifications")
              : pane === "language"
                ? t("language")
                : t("settings");

  const hasEdits =
    Boolean(pendingPhoto) ||
    displayName.trim() !== (user?.displayName ?? "") ||
    username.replace(/@/g, "").trim() !== (user?.username ?? "") ||
    bio.trim() !== (user?.bio ?? "");
  const usernameBlocked = handleStatus === "taken" || handleStatus === "wait" || handleStatus === "short";
  const profileDirty = !usernameBlocked && hasEdits;
  const showApply = profileDirty || savedFlash || busy === "profile";
  const hasEditsRef = useRef(hasEdits);
  hasEditsRef.current = hasEdits;

  function requestLeave(go: () => void) {
    if (!hasEditsRef.current) go();
    else setPendingLeave(() => go);
  }

  function discardAndLeave() {
    const go = pendingLeave;
    hasEditsRef.current = false;
    setPendingPhoto(null);
    setDisplayName(user?.displayName ?? "");
    setUsername(user?.username ?? "");
    setBio(user?.bio ?? "");
    setNameNote("");
    setUserNote("");
    setBioNote("");
    setPendingLeave(null);
    go?.();
  }

  async function applyAndLeave() {
    if (handleStatus === "taken" || handleStatus === "short") {
      setUserNote(handleStatus === "short" ? t("usernameShort") : t("usernameTaken"));
      setPendingLeave(null);
      return;
    }
    const go = pendingLeave;
    await saveProfile();
    hasEditsRef.current = false;
    setPendingLeave(null);
    go?.();
  }

  useEffect(() => {
    setLeaveGuard((go) => requestLeave(go));
    return () => setLeaveGuard(null);
  }, []);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden md:flex-row">
      <div className={`${pane === "menu" ? "flex" : "hidden"} min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-contain md:flex md:h-full md:w-80 md:max-w-80 md:flex-none md:shrink-0 md:border-r md:border-line`}>
        <div className="mt-4 grid h-14 grid-cols-[2.5rem_1fr_2.5rem] items-center px-1">
          <button
            type="button"
            aria-label={t("back")}
            onClick={() => requestLeave(onBack)}
            className="inline-flex size-10 items-center justify-center rounded-full bg-surface"
          >
            <ChevronLeft className="size-6" />
          </button>
          <h1 className="pl-4 text-lg font-semibold">{t("settings")}</h1>
          <span />
        </div>
        <div ref={menuRef} className="relative mt-4 flex min-h-0 flex-col">
          {marker >= 0 ? <span className="pointer-events-none absolute top-0 right-0 z-10 h-14 w-1 bg-[#FFC000] transition-transform duration-150 ease-out" style={{ transform: `translateY(${marker}px)` }} /> : null}
          <SettingsRow active={pane === "profile"} icon={<Pencil className="size-5" />} label={t("editProfile")} onClick={() => requestLeave(() => setPane("profile"))} />
          <SettingsRow active={pane === "account"} icon={<User className="size-5" />} label="Account and security" onClick={() => requestLeave(() => setPane("account"))} />
          <SettingsRow active={pane === "subscription"} icon={<Sparkles className="size-5" />} label="Subscription" onClick={() => requestLeave(() => setPane("subscription"))} />
          <SettingsRow active={pane === "likes"} icon={<Bookmark className="size-5" />} label={t("activity")} onClick={() => requestLeave(() => setPane("likes"))} />
          <SettingsRow active={pane === "payment"} icon={<CreditCard className="size-5" />} label={t("paymentMethod")} onClick={() => requestLeave(() => setPane("payment"))} />
          <SettingsRow active={pane === "push"} icon={<Bell className="size-5" />} label={t("pushNotifications")} onClick={() => requestLeave(() => setPane("push"))} />
          <SettingsRow active={pane === "display" || pane === "language"} icon={<Paintbrush className="size-5" />} label="Preferences" onClick={() => requestLeave(() => setPane("display"))} />
          <SettingsRow active={pane === "support"} icon={<Mail className="size-5" />} label={t("support")} onClick={() => requestLeave(() => setPane("support"))} />
          <SettingsRow active={pane === "qr"} icon={<QrCode className="size-5" />} label={t("qrCode")} onClick={() => requestLeave(() => setPane("qr"))} />
          {authEnabled && !gateSession ? (
            <button
              type="button"
              disabled={busy === "out"}
              onClick={() => setConfirmOut(true)}
              className="flex h-14 w-full items-center gap-3 px-4 text-left text-base font-medium transition-colors hover:bg-white/10"
            >
              <LogOut className="size-5" />
              {busy === "out" ? t("signingOut") : t("logOut")}
            </button>
          ) : null}
          {createdAt ? (
            <p className="px-4 py-3 text-center text-xs text-muted">
              Joined {new Date(createdAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}
            </p>
          ) : (
            <p className="px-4 py-3 text-center text-xs text-muted">Joined —</p>
          )}
          {logoutNote ? <p className="px-4 text-xs text-muted">{logoutNote}</p> : null}
        </div>
      </div>

      <div className={`${pane === "menu" ? "hidden md:flex" : "flex"} min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 pb-1 md:h-full md:px-8`}>
        <div className="flex h-full w-full flex-col overflow-hidden">
        {pane === "menu" ? null : (
        <div className={`mt-2 grid h-14 items-center ${pane === "profile" ? "grid-cols-[2.5rem_1fr_auto] md:grid-cols-[1fr_auto]" : pane === "language" ? "grid-cols-[2.5rem_1fr_2.5rem]" : "grid-cols-[2.5rem_1fr_2.5rem] md:grid-cols-1"}`}>
          <button
            type="button"
            aria-label={t("back")}
            onClick={() => {
              if (pane === "language") {
                setPane("display");
                return;
              }
              if (pane === "profile") {
                requestLeave(() => {
                  if (start === "profile") onBack();
                  else setPane("menu");
                });
                return;
              }
              requestLeave(() => setPane("menu"));
            }}
            className={`inline-flex size-10 items-center justify-center rounded-full ${pane === "language" ? "" : "md:hidden"}`}
          >
            <ChevronLeft className="size-6" />
          </button>
          <h1 className={`text-left text-lg font-semibold underline decoration-white/40 decoration-1 underline-offset-4 ${pane === "language" ? "pl-2" : ""}`}>{title}</h1>
          {pane === "profile" ? (
            <button
              type="button"
              disabled={!profileDirty || busy === "profile"}
              onClick={() => void saveProfile()}
              className={`h-9 rounded-full px-4 text-sm font-semibold transition-[opacity,transform,background-color] duration-500 ease-in-out ${showApply ? "bg-[#22c55e] text-white opacity-100" : "pointer-events-none scale-95 opacity-0"}`}
            >
              {busy === "profile" ? t("saving") : savedFlash ? t("savedBang") : t("applyChanges")}
            </button>
          ) : (
            <span className={pane === "language" ? "" : "md:hidden"} />
          )}
        </div>
        )}

      {pane === "profile" ? (
        <div className="flex min-h-0 flex-1 gap-8 overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-2">
          <div className="flex flex-col items-center gap-2">
            <label className="relative cursor-pointer">
              <img
                src={pendingPhoto || user?.profileImageUrl || "/default-avatar.png"}
                alt=""
                className="size-28 rounded-full object-cover"
              />
              <span className="absolute right-0 bottom-0 inline-flex size-8 items-center justify-center rounded-full bg-white text-black shadow">
                <Camera className="size-4" />
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={busy === "photo"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (!file.type.startsWith("image/")) {
                    setPhotoNote("Choose an image.");
                    return;
                  }
                  const url = URL.createObjectURL(file);
                  const img = new Image();
                  img.onload = () => {
                    const frame = CROP_FRAME;
                    const circle = CROP_CIRCLE;
                    const scale = Math.max(circle / img.width, circle / img.height);
                    setCrop({
                      url,
                      width: img.width,
                      height: img.height,
                      scale,
                      x: (frame - img.width * scale) / 2,
                      y: (frame - img.height * scale) / 2,
                    });
                  };
                  img.onerror = () => {
                    URL.revokeObjectURL(url);
                    setPhotoNote("Could not read that image.");
                  };
                  img.src = url;
                }}
              />
            </label>
            <p className="text-sm text-muted">{busy === "photo" ? t("saving") : t("changePhoto")}</p>
          </div>
          {photoNote ? <p className="px-1 text-center text-xs text-muted">{photoNote}</p> : null}

          <div>
            <label className="px-1 text-sm font-medium" htmlFor="display-name">
              {t("nameLabel")}
            </label>
            <div className="mt-1 flex h-12 items-center rounded-full border border-line bg-surface px-4">
              <input
                id="display-name"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setSavedFlash(false);
                }}
                autoComplete="name"
                className="h-full min-w-0 flex-1 bg-transparent text-base outline-none"
              />
            </div>
            {nameNote ? <p className="px-1 pt-1 text-xs text-muted">{nameNote}</p> : null}
          </div>

          <div>
            <label className="px-1 text-sm font-medium" htmlFor="profile-username">
              {t("username")}
            </label>
            <div className="mt-1 flex h-12 items-center rounded-full border border-line bg-surface px-4">
              <span className="select-none text-base">@</span>
              <input
                id="profile-username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value.replace(/@/g, ""));
                  setSavedFlash(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && username.length === 0) e.preventDefault();
                }}
                autoComplete="username"
                className="h-full min-w-0 flex-1 bg-transparent text-base outline-none"
              />
              <HandleMark status={handleStatus} />
            </div>
            {handleStatus === "taken" ? <p className="px-1 pt-1 text-xs text-[#ff3b30]">{t("usernameTaken")}</p> : null}
            {handleStatus === "short" ? <p className="px-1 pt-1 text-xs text-[#ff3b30]">{t("usernameShort")}</p> : null}
            {userNote ? <p className="px-1 pt-1 text-xs text-muted">{userNote}</p> : null}
          </div>

          <div>
            <label className="px-1 text-sm font-medium" htmlFor="bio">
              {t("bio")}
            </label>
            <div className="mt-1 rounded-3xl border border-line bg-surface p-3">
              <textarea
                id="bio"
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value.slice(0, 150));
                  setSavedFlash(false);
                }}
                rows={3}
                className="w-full resize-none bg-transparent text-base outline-none"
              />
              <span className="text-xs text-muted">{bio.trim().length}/150</span>
            </div>
            {bioNote ? <p className="px-1 pt-1 text-xs text-muted">{bioNote}</p> : null}
          </div>

          <div>
            <label className="px-1 text-sm font-medium" htmlFor="location">Location</label>
            <div className="mt-1 flex h-12 items-center rounded-full border border-line bg-surface px-4">
              <input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted" />
            </div>
          </div>

          <div>
            <p className="px-1 text-sm font-medium">Social media</p>
            <div className="mt-2 space-y-2">
              {instagram ? <p className="text-sm text-muted">Instagram: @{instagram}</p> : null}
              {youtube ? <p className="text-sm text-muted">YouTube: {youtube}</p> : null}
              {twitter ? <p className="text-sm text-muted">X: @{twitter}</p> : null}
              <button type="button" onClick={() => setAddingSocial(true)} className="h-10 rounded-full border border-line px-4 text-sm font-medium">Add social media</button>
              {addingSocial ? (
                <div className="space-y-2">
                  <select value={socialType} onChange={(e) => setSocialType(e.target.value)} className="h-10 w-full rounded-full border border-line bg-surface px-3 text-sm">
                    <option value="instagram">Instagram</option>
                    <option value="youtube">YouTube</option>
                    <option value="twitter">X / Twitter</option>
                  </select>
                  <input value={socialInput} onChange={(e) => setSocialInput(e.target.value)} placeholder="username or link" className="h-10 w-full rounded-full border border-line bg-surface px-4 text-sm outline-none" />
                  <button type="button" onClick={() => { if (socialType === "instagram") setInstagram(socialInput); else if (socialType === "youtube") setYoutube(socialInput); else setTwitter(socialInput); setAddingSocial(false); setSocialInput(""); }} className="h-10 rounded-full bg-[#22c55e] px-4 text-sm font-semibold text-white">Add</button>
                </div>
              ) : null}
            </div>
          </div>
          </div>
          <div className="sticky top-6 ml-auto mr-4 flex w-80 shrink-0 flex-col self-start">
            <div className="rounded-2xl border border-line bg-surface p-3 pb-80 text-center">
              <img src={pendingPhoto || user?.profileImageUrl || "/default-avatar.png"} alt="" className="mx-auto size-24 rounded-full object-cover" />
              <p className="mt-2 text-sm font-semibold text-[#FFC000]">Level {getLevel()}</p>
              <p className="mt-2 text-lg font-bold">{displayName || "Admin"} {typeof window !== "undefined" && (window as unknown as { subscribed?: string }).subscribed ? <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs text-black">{(window as unknown as { subscribed: string }).subscribed}</span> : null}</p>
              <p className="text-sm text-muted">@{username || "admin"}</p>
              <p className="mt-2 text-sm">{bio || "Official profile"}</p>
              <div className="mt-2 space-y-1 text-left text-sm text-muted">
                <p>Active now</p>
                <p>Joined Oct 2026</p>
              </div>
              <div className="mt-2 flex justify-around border-t border-line pt-2">
                <div><p className="text-lg font-semibold">0</p><p className="text-xs text-muted">Followers</p></div>
                <div><p className="text-lg font-semibold">0</p><p className="text-xs text-muted">Following</p></div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {pane === "account" ? (
        <div className="mx-auto mt-6 flex w-full max-w-md flex-col gap-3">
          <AccountRow
            label={t("email")}
            value={maskEmail(user?.primaryEmail ?? "")}
            open={openAccount === "email"}
            onToggle={() => setOpenAccount(openAccount === "email" ? null : "email")}
          >
            <form onSubmit={saveEmail} className="flex flex-col gap-2">
              <input
                id="account-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="h-12 rounded-full border border-line bg-canvas px-4 text-base outline-none"
              />
              <button
                type="submit"
                disabled={busy === "email" || email.trim().toLowerCase() === (user?.primaryEmail ?? "").toLowerCase()}
                className="h-11 rounded-full bg-[#22c55e] text-sm font-semibold text-white disabled:opacity-40"
              >
                {busy === "email" ? t("saving") : t("apply")}
              </button>
              {emailNote ? <p className="px-1 text-xs text-muted">{emailNote}</p> : null}
            </form>
          </AccountRow>

          <AccountRow
            label={t("phone")}
            value={maskPhone(phone) || t("phoneNotAdded")}
            open={openAccount === "phone"}
            onToggle={() => setOpenAccount(openAccount === "phone" ? null : "phone")}
          >
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (phone.replace(/\D/g, "").length < 8) return;
                setPhoneSent(true);
              }}
            >
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+1 514 000 0000"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setPhoneSent(false);
                  setPhoneCode("");
                }}
                className="h-12 rounded-full border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
              />
              <button
                type="submit"
                disabled={phone.replace(/\D/g, "").length < 8}
                className="h-11 rounded-full bg-[#22c55e] text-sm font-semibold text-white disabled:opacity-40"
              >
                {t("sendCode")}
              </button>
              {phoneSent ? (
                <>
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder={t("confirmationCode")}
                    value={phoneCode}
                    onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="h-12 rounded-full border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
                  />
                  <p className="px-1 text-xs text-muted">{t("phoneNotLive")}</p>
                </>
              ) : null}
            </form>
          </AccountRow>

          <AccountRow
            label={t("password")}
            value={t("changePassword")}
            open={openAccount === "password"}
            onToggle={() => {
              setPasswordOk(false);
              setPassNote("");
              setOpenAccount(openAccount === "password" ? null : "password");
            }}
          >
            <form onSubmit={savePassword} className="flex flex-col gap-2">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setPasswordOk(false);
                  setNewPassword("");
                  setConfirmNew("");
                }}
                autoComplete="current-password"
                placeholder={t("currentPassword")}
                className="h-12 rounded-full border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
              />
              {checkingPass ? <Loader2 className="size-4 animate-spin text-muted" /> : null}
              {passwordOk ? (
                <>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder={t("newPassword")}
                    className="h-12 rounded-full border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
                  />
                  <input
                    type="password"
                    value={confirmNew}
                    onChange={(e) => setConfirmNew(e.target.value)}
                    autoComplete="new-password"
                    placeholder={t("confirmPassword")}
                    className="h-12 rounded-full border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
                  />
                  <button type="submit" disabled={busy === "pass"} className="h-11 rounded-full bg-[#22c55e] text-sm font-semibold text-white">
                    {busy === "pass" ? t("saving") : t("changePassword")}
                  </button>
                </>
              ) : null}
              {passNote ? <p className="px-1 text-xs text-muted">{passNote}</p> : null}
            </form>
          </AccountRow>
        </div>
      ) : null}

      {pane === "likes" ? <SavedActivity /> : null}

      {pane === "purchases" ? (
        <Purchases tab={purchaseTab} onTab={setPurchaseTab} />
      ) : null}

      {pane === "support" ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SupportForm />
        </div>
      ) : null}
      {pane === "payment" ? <PaymentMethod /> : null}
      {pane === "display" ? <DisplaySettings onLanguage={() => setPane("language")} /> : null}
      {pane === "push" ? <PushSettings /> : null}
      {pane === "security" ? <SecuritySettings onPassword={() => { setPane("account"); setOpenAccount("password"); }} /> : null}
      {pane === "subscription" ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <h2 className="mb-4 text-lg font-semibold">Subscription</h2>
          {typeof window !== "undefined" && localStorage.getItem("kupidz-sub") ? (
            <>
              <p className="mb-4 text-sm text-muted">Current plan: {localStorage.getItem("kupidz-sub") === "max" ? "Clone Max" : "Clone Plus"}</p>
              <div className="flex flex-col gap-3">
                <button type="button" onClick={() => { localStorage.setItem("kupidz-sub", "plus"); window.location.reload(); }} className="h-12 rounded-xl border border-line px-4 text-left hover:bg-white/5">
                  Switch to Plus ($9.99/mo)
                </button>
                <button type="button" onClick={() => { localStorage.setItem("kupidz-sub", "max"); window.location.reload(); }} className="h-12 rounded-xl border border-line px-4 text-left hover:bg-white/5">
                  Switch to Max ($19.99/mo)
                </button>
                <button type="button" onClick={() => { localStorage.removeItem("kupidz-sub"); window.location.reload(); }} className="h-12 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-left text-rose-400">
                  Cancel subscription
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <button type="button" onClick={() => { localStorage.setItem("kupidz-sub", "plus"); window.location.reload(); }} className="h-12 rounded-xl border border-line px-4 text-left hover:bg-white/5">
                Subscribe to Plus ($9.99/mo)
              </button>
              <button type="button" onClick={() => { localStorage.setItem("kupidz-sub", "max"); window.location.reload(); }} className="h-12 rounded-xl border border-line px-4 text-left hover:bg-white/5">
                Subscribe to Max ($19.99/mo)
              </button>
            </div>
          )}
        </div>
      ) : null}
      {pane === "qr" && user?.username && user.id ? (
        <div className="mx-auto mt-8 w-fit rounded-2xl bg-white p-3">
          <ProfileQr username={user.username} userId={user.id} />
        </div>
      ) : null}
      {pane === "language" ? <LanguageList /> : null}
        </div>
      </div>
      {pendingLeave ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
          <button type="button" aria-label={t("cancel")} className="absolute inset-0 bg-black/60" onClick={() => setPendingLeave(null)} />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-xl">
            <p className="text-lg font-semibold leading-snug">{t("applyChangesAsk")}</p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={busy === "profile"}
                onClick={() => void applyAndLeave()}
                className="h-11 rounded-full bg-[#22c55e] text-sm font-semibold text-white"
              >
                {busy === "profile" ? t("saving") : t("applyChanges")}
              </button>
              <button type="button" onClick={discardAndLeave} className="h-11 rounded-full bg-white text-sm font-semibold text-[#111114]">
                {t("dontApply")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {confirmOut ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
          <button type="button" aria-label={t("cancel")} className="absolute inset-0 bg-black/60" onClick={() => setConfirmOut(false)} />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-xl">
            <p className="text-lg font-semibold leading-snug">{t("confirmLogout")}</p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={busy === "out"}
                onClick={() => {
                  setBusy("out");
                  setLogoutNote("");
                  stayOnAccount();
                  try {
                    window.sessionStorage.removeItem("grok-auth.bearer-token");
                  } catch {
                    /* ignore */
                  }
                  const form = document.createElement("form");
                  form.method = "POST";
                  form.action = "/logout";
                  document.body.appendChild(form);
                  form.submit();
                }}
                className="h-11 rounded-full bg-[#ff3b30] text-sm font-semibold text-white"
              >
                {busy === "out" ? t("signingOut") : t("logOut")}
              </button>
              <button type="button" onClick={() => setConfirmOut(false)} className="h-11 rounded-full bg-white text-sm font-semibold text-[#111114]">
                {t("cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {confirmCreator ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
          <button type="button" aria-label={t("cancel")} className="absolute inset-0 bg-black/60" onClick={() => setConfirmCreator(false)} />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-xl">
            <p className="text-lg font-semibold leading-snug">{creator ? t("confirmPersonal") : t("confirmCreator")}</p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !creator;
                  setCreator(next);
                  setCreatorAccount(next);
                  setConfirmCreator(false);
                  if (next) onBack();
                }}
                className="k-brand h-11 rounded-full text-sm font-semibold"
              >
                {creator ? t("switchPersonal") : t("switchCreator")}
              </button>
              <button type="button" onClick={() => setConfirmCreator(false)} className="h-11 rounded-full bg-canvas text-sm font-semibold">
                {t("cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {crop ? (
        <PhotoCrop
          crop={crop}
          busy={busy === "photo"}
          onChange={setCrop}
          onCancel={() => {
            URL.revokeObjectURL(crop.url);
            setCrop(null);
          }}
          onSave={() => void saveCrop()}
        />
      ) : null}
    </div>
  );
}

function cardBrand(digits: string) {
  if (/^3[47]/.test(digits)) return "Amex";
  if (/^4/.test(digits)) return "Visa";
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return "Mastercard";
  return "Card";
}

function luhn(digits: string) {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function PaymentMethod() {
  const { t } = useI18n();
  const [card, setCard] = useState<SavedCard | null>(null);
  const [editing, setEditing] = useState(false);
  const [holder, setHolder] = useState("");
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void getPaymentMethod()
      .then((saved) => {
        if (!alive) return;
        setCard(saved);
        setEditing(!saved);
      })
      .catch(() => {
        if (alive) setEditing(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    const digits = number.replace(/\D/g, "");
    const exp = expiry.replace(/\D/g, "");
    const month = Number(exp.slice(0, 2));
    const year = Number(`20${exp.slice(2, 4)}`);
    const code = cvc.replace(/\D/g, "");
    const brand = cardBrand(digits);
    const cvcOk = brand === "Amex" ? code.length === 4 : code.length === 3;
    if (holder.trim().length < 2 || digits.length < 13 || digits.length > 19 || !luhn(digits) || exp.length !== 4 || !cvcOk) {
      setNote(t("cardInvalid"));
      return;
    }
    setBusy(true);
    setNote("");
    const saved = await savePaymentMethod({
      data: { brand, last4: digits.slice(-4), expMonth: month, expYear: year, holder: holder.trim() },
    });
    setBusy(false);
    if (!saved.ok) {
      setNote(t("cardInvalid"));
      return;
    }
    setCard({ brand, last4: digits.slice(-4), expMonth: month, expYear: year, holder: holder.trim() });
    setNumber("");
    setCvc("");
    setExpiry("");
    setEditing(false);
    setNote(t("cardSaved"));
  }

  return (
    <div className="mx-auto mt-6 flex w-full max-w-md flex-col gap-4">
      {card && !editing ? (
        <div className="rounded-3xl bg-surface p-4">
          <div className="flex items-center gap-3">
            <CreditCard className="size-5" />
            <div>
              <p className="text-base font-medium">{card.brand} •••• {card.last4}</p>
              <p className="text-sm text-muted">{card.holder}</p>
              <p className="text-sm text-muted">{String(card.expMonth).padStart(2, "0")}/{String(card.expYear).slice(-2)}</p>
            </div>
          </div>
          <button type="button" onClick={() => { setEditing(true); setNote(""); }} className="mt-4 h-11 w-full rounded-full bg-canvas text-sm font-semibold">
            {t("replaceCard")}
          </button>
          {note ? <p className="px-1 pt-2 text-xs text-muted">{note}</p> : null}
        </div>
      ) : (
        <form onSubmit={(e) => void onSave(e)} className="flex flex-col gap-3">
          <label className="px-1 text-sm font-medium" htmlFor="card-name">{t("cardName")}</label>
          <input id="card-name" value={holder} onChange={(e) => setHolder(e.target.value)} autoComplete="cc-name" className="h-12 rounded-full border border-line bg-surface px-4 text-base outline-none" />
          <label className="px-1 text-sm font-medium" htmlFor="card-number">{t("cardNumber")}</label>
          <input
            id="card-number"
            inputMode="numeric"
            autoComplete="cc-number"
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/[^\d ]/g, "").replace(/(\d{4})(?=\d)/g, "$1 ").slice(0, 23))}
            placeholder="1234 5678 9012 3456"
            className="h-12 rounded-full border border-line bg-surface px-4 text-base outline-none placeholder:text-muted"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="px-1 text-sm font-medium" htmlFor="card-exp">{t("cardExpiry")}</label>
              <input
                id="card-exp"
                inputMode="numeric"
                autoComplete="cc-exp"
                value={expiry}
                placeholder="MM/YY"
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setExpiry(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits);
                }}
                className="mt-1 h-12 w-full rounded-full border border-line bg-surface px-4 text-base outline-none placeholder:text-muted"
              />
            </div>
            <div>
              <label className="px-1 text-sm font-medium" htmlFor="card-cvc">{t("cardCvc")}</label>
              <input
                id="card-cvc"
                inputMode="numeric"
                autoComplete="cc-csc"
                value={cvc}
                onChange={(e) => setCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="123"
                className="mt-1 h-12 w-full rounded-full border border-line bg-surface px-4 text-base outline-none placeholder:text-muted"
              />
            </div>
          </div>
          <button type="submit" disabled={busy} className="k-brand mt-2 h-11 rounded-full text-sm font-semibold">
            {busy ? t("saving") : t("addCard")}
          </button>
          {note ? <p className="px-1 text-xs text-muted">{note}</p> : null}
        </form>
      )}
    </div>
  );
}

function SecuritySettings({ onPassword }: { onPassword: () => void }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto mt-2 w-full max-w-md">
      <button type="button" onClick={onPassword} className="flex h-14 w-full items-center justify-between text-left text-base font-medium">
        <span className="inline-flex items-center gap-3">
          <Lock className="size-5" />
          {t("changePassword")}
        </span>
        <ChevronRight className="size-5 text-muted" />
      </button>
    </div>
  );
}

function PushSettings() {
  const { t } = useI18n();
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem("kupidz-push") === "on" && (typeof Notification === "undefined" || Notification.permission === "granted");
    } catch {
      return false;
    }
  });
  const [denied, setDenied] = useState(false);

  async function toggle() {
    if (on) {
      localStorage.setItem("kupidz-push", "off");
      setOn(false);
      setDenied(false);
      return;
    }
    if (typeof Notification === "undefined") {
      setDenied(true);
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      localStorage.setItem("kupidz-push", "on");
      setOn(true);
      setDenied(false);
      return;
    }
    localStorage.setItem("kupidz-push", "off");
    setOn(false);
    setDenied(true);
  }

  return (
    <div className="mx-auto mt-2 w-full max-w-md">
      <button type="button" onClick={() => void toggle()} className="flex h-14 w-full items-center justify-between text-left text-base font-medium">
        <span className="inline-flex items-center gap-3">
          <Bell className="size-5" />
          {t("pushNotifications")}
        </span>
        <span className={`inline-flex h-7 w-12 items-center rounded-full p-1 ${on ? "k-brand" : "bg-bubble"}`}>
          <span className={`size-5 rounded-full bg-surface ${on ? "ml-auto" : ""}`} />
        </span>
      </button>
      {denied ? <p className="px-1 text-sm text-muted">{t("pushDenied")}</p> : null}
    </div>
  );
}

function DisplaySettings({ onLanguage }: { onLanguage: () => void }) {
  const { t } = useI18n();
  const theme = useSyncExternalStore(subscribeTheme, getTheme, () => "light" as const);
  const dark = theme === "dark";
  const [nsfw, setNsfw] = useState(() => localStorage.getItem("kupidz-nsfw") === "1");
  return (
    <div className="mx-auto mt-2 flex w-full max-w-md flex-col">
      <button type="button" onClick={() => {
        const next = dark ? "light" : "dark";
        setTheme(next);
        void authClient.updateUser({ theme: next });
      }} className="flex h-14 w-full items-center justify-between text-left text-base font-medium">
        <span className="inline-flex items-center gap-3">
          {dark ? <Moon className="size-5" /> : <Sun className="size-5" />}
          {t("darkMode")}
        </span>
        <span className={`inline-flex h-7 w-12 items-center rounded-full p-1 ${dark ? "k-brand" : "bg-bubble"}`}>
          <span className={`size-5 rounded-full bg-surface ${dark ? "ml-auto" : ""}`} />
        </span>
      </button>
      <button type="button" onClick={() => {
        const next = !nsfw;
        setNsfw(next);
        localStorage.setItem("kupidz-nsfw", next ? "1" : "0");
      }} className="flex h-14 w-full items-center justify-between text-left text-base font-medium">
        <span>18+ content</span>
        <span className={`inline-flex h-7 w-12 items-center rounded-full p-1 ${nsfw ? "k-brand" : "bg-bubble"}`}>
          <span className={`size-5 rounded-full bg-surface ${nsfw ? "ml-auto" : ""}`} />
        </span>
      </button>
      <button type="button" onClick={onLanguage} className="flex h-14 w-full items-center gap-3 text-left text-base font-medium">
        <Languages className="size-5" />
        <span className="flex-1">{t("language")}</span>
        <ChevronRight className="size-5 text-muted" />
      </button>
      <StartPageSetting />
    </div>
  );
}

function KupsBalance() {
  const [balance, setBalance] = useState(0);
  const [packs, setPacks] = useState<{ id: string; kups: number; price: number }[]>([]);
  const [open, setOpen] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);

  useEffect(() => {
    void getBalance().then((b) => setBalance(b.balance));
    void getPacks().then(setPacks);
  }, []);

  async function buy(packId: string) {
    setBuying(packId);
    const result = await buyPack({ data: { packId } });
    if (result.ok) {
      const b = await getBalance();
      setBalance(b.balance);
      setOpen(false);
    }
    setBuying(null);
  }

  return (
    <div className="mb-4">
      <button type="button" onClick={() => window.location.href = "/kups"} className="flex h-12 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium">
        <img src="/gold.png" alt="" className="size-5 object-contain" />
        <span>{balance.toLocaleString()} Gold</span>
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-3xl bg-surface p-6">
            <div className="mb-6 text-center">
              <p className="text-sm uppercase tracking-wider text-muted">Your balance</p>
              <p className="mt-1 flex items-center justify-center gap-2 text-3xl font-bold">{balance.toLocaleString()} <img src="/gold.png" alt="" className="size-8 object-contain" /></p>
            </div>
            <p className="mb-4 text-center text-sm text-muted">Get more Gold to unlock Clones, messages, and more.</p>
            <div className="flex flex-col gap-3">
              {packs.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  disabled={buying === pack.id}
                  onClick={() => void buy(pack.id)}
                  className="flex h-16 items-center justify-between rounded-2xl border border-line bg-canvas px-5 transition-colors hover:border-amber-500/50 disabled:opacity-50"
                >
                  <div className="text-left">
                    <p className="text-lg font-semibold">{pack.kups.toLocaleString()} Gold</p>
                    <p className="text-xs text-muted">{(pack.kups / pack.price).toFixed(0)} per dollar</p>
                  </div>
                  <span className="rounded-full bg-amber-500 px-4 py-2 text-sm font-semibold text-black">
                    {buying === pack.id ? "..." : `$${pack.price}`}
                  </span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setOpen(false)} className="mt-5 h-11 w-full rounded-full text-sm text-muted hover:text-ink">
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StartPageSetting() {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(() => localStorage.getItem("kupidz-start") || "home");
  const [pending, setPending] = useState<string | null>(null);
  const options = [
    { id: "home", label: "Home" },
    { id: "purchases", label: "Collections" },
    { id: "chats", label: "Messages" },
    { id: "notes", label: "Notifications" },
    { id: "account", label: "Account" },
  ];
  const current = options.find((o) => o.id === start)?.label || "Home";
  if (typeof window !== "undefined" && window.innerWidth >= 768) return null;

  function confirm() {
    if (!pending) return;
    setStart(pending);
    localStorage.setItem("kupidz-start", pending);
    setPending(null);
    setOpen(false);
  }

  return (
    <div className="md:hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex h-14 w-full items-center justify-between text-left text-base font-medium">
        <span>Start page</span>
        <span className="flex items-center gap-2 text-sm text-muted">
          {current}
          <ChevronRight className={`size-5 transition-transform ${open ? "rotate-90" : ""}`} />
        </span>
      </button>
      {open ? (
        <div className="mb-3 overflow-hidden rounded-2xl border border-line bg-surface">
          {options.map((opt) => (
            <button key={opt.id} type="button" onClick={() => opt.id !== start && setPending(opt.id)} className={`flex h-12 w-full items-center justify-between px-4 text-left text-sm ${start === opt.id ? "font-semibold" : ""}`}>
              {opt.label}
              {start === opt.id ? <Check className="size-4 text-accent" /> : null}
            </button>
          ))}
        </div>
      ) : null}
      {pending ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-surface p-5 text-center">
            <p className="text-base font-semibold">Change start page?</p>
            <p className="mt-1 text-sm text-muted">The app will open to {options.find((o) => o.id === pending)?.label} every time.</p>
            <div className="mt-4 flex gap-3">
              <button type="button" onClick={() => setPending(null)} className="h-11 flex-1 rounded-full border border-line text-sm font-medium">Cancel</button>
              <button type="button" onClick={confirm} className="h-11 flex-1 rounded-full bg-accent text-sm font-semibold text-white">Confirm</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SupportForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { t } = useI18n();

  if (sentTo) {
    return (
      <>
      <div className="mx-auto flex w-full max-w-md flex-col items-center px-2 py-10 text-center">
        <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-canvas text-accent">
          <Check className="size-7" />
        </div>
        <p className="text-lg font-semibold">{t("requestReceived")}</p>
        <p className="mt-1 max-w-xs text-sm text-muted">{t("replyTo", { email: sentTo })}</p>
        <button type="button" onClick={() => setSentTo("")} className="mt-6 h-11 rounded-full bg-canvas px-5 text-sm font-semibold">
          {t("sendAnother")}
        </button>
      </div>
      <FeedbackForm />
      </>
    );
  }

  return (
    <>
    <form
      className="mx-auto mt-4 flex w-full max-w-md flex-col gap-3"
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
      <p className="text-sm text-muted">{t("supportLead")}</p>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("name")}
        <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="h-10 rounded-2xl border border-line bg-surface px-3.5 text-base font-normal outline-none" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("email")}
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="h-10 rounded-2xl border border-line bg-surface px-3.5 text-base font-normal outline-none" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("message")}
        <textarea required value={message} onChange={(e) => setMessage(e.target.value)} rows={5} className="resize-none rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-base font-normal outline-none" />
      </label>
      <button type="submit" disabled={busy} className="k-brand h-10 rounded-full text-sm font-semibold">
        {busy ? t("sending") : t("sendRequest")}
      </button>
      {error ? <p className="text-center text-sm text-muted">{error}</p> : null}
    </form>
    <FeedbackForm />
    </>
  );
}

function FeedbackForm() {
  const { user } = useCurrentUserState();
  const { t } = useI18n();
  const [category, setCategory] = useState("");
  const [idea, setIdea] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (sent) {
    return <p className="mt-8 text-center text-sm font-medium">{t("feedbackSent")}</p>;
  }

  return (
    <form
      className="mx-auto mt-8 flex w-full max-w-md flex-col gap-3 border-t border-line pt-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!category.trim() || !idea.trim()) return;
        setBusy(true);
        setError("");
        const reply = user?.primaryEmail || "help.kupidz@gmail.com";
        const body = new FormData();
        body.set("name", user?.displayName || user?.username || "MyHotClone user");
        body.set("email", reply);
        body.set("message", `Category: ${category.trim()}\n\n${idea.trim()}`);
        body.set("_replyto", reply);
        body.set("_subject", "MyHotClone feedback");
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
            if (!res.ok || data?.success === false || data?.success === "false") {
              setError(/rate limit/i.test(note) ? t("tryAgain") : t("sendFail"));
              return;
            }
            setSent(true);
          })
          .catch(() => setError(t("sendFail")))
          .finally(() => setBusy(false));
      }}
    >
      <p className="text-sm text-muted">{t("feedbackLead")}</p>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("feedbackCategory")}
        <input required value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 rounded-2xl border border-line bg-surface px-3.5 text-base font-normal outline-none" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t("feedbackIdea")}
        <textarea required value={idea} onChange={(e) => setIdea(e.target.value)} rows={4} className="resize-none rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-base font-normal outline-none" />
      </label>
      <button type="submit" disabled={busy} className="k-brand h-10 rounded-full text-sm font-semibold">
        {busy ? t("sending") : t("sendFeedback")}
      </button>
      {error ? <p className="text-center text-sm text-muted">{error}</p> : null}
    </form>
  );
}

function LanguageList() {
  const { lang, setLang, t } = useI18n();
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<(typeof languages)[number]["id"] | null>(null);
  const pendingLabel = languages.find((item) => item.id === pending)?.label;
  const q = query.trim().toLowerCase();
  const shown = languages.filter((item) => !q || item.english.toLowerCase().includes(q) || item.label.toLowerCase().includes(q));

  return (
    <div className="relative mt-2">
      <label className="flex h-11 items-center gap-2 rounded-full border border-line px-4 text-muted">
        <Search className="size-4 shrink-0" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchLanguages")}
          className="h-full w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
        />
      </label>
      <div className="mt-2">
        {shown.map((item) => {
          const active = item.id === lang;
          const name = item.english === item.label ? item.english : `${item.english} – ${item.label}`;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setPending(item.id === lang ? null : item.id)}
              className="flex h-12 w-full items-center justify-between gap-3 text-left"
            >
              <span className={active ? "font-semibold" : "font-medium"}>{name}</span>
              <span className={`inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] border ${active ? "border-accent bg-accent text-white" : "border-muted"}`}>
                {active ? <Check className="size-3.5" /> : null}
              </span>
            </button>
          );
        })}
        {shown.length === 0 ? <p className="py-8 text-center text-sm text-muted">{t("nothingMatches")}</p> : null}
      </div>
      {pending && pendingLabel ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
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
                  void authClient.updateUser({ lang: pending });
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
      <span className="sr-only">{t("language")}</span>
    </div>
  );
}

function SavedActivity() {
  const { t } = useI18n();
  const library = useLibrary();
  const custom = library.boards.filter((board) => board.id !== "saved");
  const tabs = [
    { id: "history", label: "History" },
    { id: "likes", label: "Likes" },
    { id: "saved", label: "Saved" },
    ...custom.map((board) => ({ id: board.id, label: board.name })),
  ];
  const [tab, setTab] = useState("history");
  const ids =
    tab === "history"
      ? library.history
      : tab === "likes"
        ? library.likes
        : library.boards.find((board) => board.id === tab)?.postIds ?? [];
  const posts = ids.map((id) => library.posts[id]).filter(Boolean);
  return (
    <div className="mt-4">
      <div className="flex gap-2 overflow-x-auto">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${tab === item.id ? "bg-ink text-canvas" : "bg-surface text-muted"}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {posts.length === 0 ? (
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-surface px-4 py-3.5">
          <Bookmark className="size-5" />
          <p className="text-sm text-muted">{t("nothingToSee")}</p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-px">
          {posts.map((post) => (
            <button key={post.id} type="button" onClick={() => openMedia(post.url, post.kind)} className="overflow-hidden">
              {post.kind === "video" ? (
                <video src={post.url} className="pointer-events-none aspect-[3/4] w-full bg-black object-cover" muted playsInline />
              ) : (
                <img src={post.url} alt="" className="aspect-[3/4] w-full object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Purchases({ tab, onTab }: { tab: "all" | "pictures" | "videos"; onTab: (tab: "all" | "pictures" | "videos") => void }) {
  const { t } = useI18n();
  const items: { id: string; url: string; kind: "image" | "video" }[] = [];
  const shown = items.filter((item) => (tab === "pictures" ? item.kind === "image" : tab === "videos" ? item.kind === "video" : true));
  const tabs = [
    ["all", t("all")],
    ["pictures", t("pictures")],
    ["videos", t("videos")],
  ] as const;
  return (
    <div className="mx-auto mt-4 w-full max-w-lg">
      <div className="grid grid-cols-3 gap-2">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onTab(id)}
            className={`h-10 rounded-full text-sm font-semibold ${tab === id ? "bg-ink text-canvas" : "bg-surface text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="px-2 py-16 text-center text-sm text-muted">{t("nothingToSee")}</p>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-line">
          {shown.map((item) => (
            <div key={item.id} className="relative aspect-[3/4] bg-canvas">
              {item.kind === "video" ? (
                <video src={item.url} className="size-full object-cover" muted playsInline />
              ) : (
                <img src={item.url} alt="" className="size-full object-cover" />
              )}
              {item.kind === "video" ? (
                <Play className="absolute bottom-1.5 left-1.5 size-3 fill-white text-white" />
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function HandleMark({ status }: { status: "idle" | "wait" | "taken" | "free" | "short" }) {
  if (status === "wait") return <Loader2 className="size-4 shrink-0 animate-spin text-muted/70" />;
  if (status === "taken" || status === "short") return <X className="size-5 shrink-0 text-[#ff3b30]" />;
  if (status === "free") return <Check className="size-5 shrink-0 text-[#22c55e]" />;
  return null;
}

function SettingsRow({ icon, label, onClick, active, index }: { icon: ReactNode; label: string; onClick: () => void; active?: boolean; index?: number }) {
  return (
    <button type="button" data-on={active ? "true" : "false"} onClick={onClick} className={`relative flex h-14 w-full items-center gap-3 px-4 pr-5 text-left transition-colors hover:bg-white/10 ${active ? "bg-white/10" : ""}`}>
      {icon}
      <span className="flex-1 text-base font-medium">{label}</span>
      <ChevronRight className="size-5 text-muted" />
    </button>
  );
}

let keptAuthMode: "in" | "up" | "code" | "forgot" | "reset-code" | "reset-password" = "in";
let keptName = "";
let keptEmail = "";
let keptPassword = "";
let keptCode = "";
let keptSentAt = 0;
let keptResetToken = "";
let keptFailedLogin = false;

export function SignInCard({ plain = false }: { plain?: boolean }) {
  const [mode, setModeState] = useState<"in" | "up" | "code" | "forgot" | "reset-code" | "reset-password">(keptAuthMode);
  const [name, setNameState] = useState(keptName);
  const [email, setEmailState] = useState(keptEmail);
  const [password, setPasswordState] = useState(keptPassword);
  const [code, setCodeState] = useState(keptCode);
  const [sentAt, setSentAtState] = useState(keptSentAt);
  const [resetToken, setResetTokenState] = useState(keptResetToken);
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [failedLogin, setFailedLoginState] = useState(keptFailedLogin);
  const [now, setNow] = useState(() => Date.now());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [nameStatus, setNameStatus] = useState<"idle" | "wait" | "taken" | "free" | "short">("idle");
  const { t } = useI18n();
  const setNav = useMessenger((s) => s.setNav);
  const waitLeft = Math.max(0, 60 - Math.floor((now - sentAt) / 1000));

  useEffect(() => {
    if (mode !== "up") return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameStatus("idle");
      return;
    }
    setNameStatus("wait");
    let alive = true;
    const timer = window.setTimeout(() => {
      if (trimmed.length < 3) {
        if (alive) setNameStatus("short");
        return;
      }
      void checkSignupTaken({ data: { email: "", name: trimmed } })
        .then((result) => {
          if (!alive) return;
          setNameStatus(result.usernameTaken ? "taken" : "free");
        })
        .catch(() => {
          if (alive) setNameStatus("idle");
        });
    }, 1500);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [name, mode]);

  useEffect(() => {
    if (mode !== "code" && mode !== "reset-code") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [mode]);

  function setSentAt(next: number) {
    keptSentAt = next;
    setSentAtState(next);
  }
  function setResetToken(next: string) {
    keptResetToken = next;
    setResetTokenState(next);
  }
  function setFailedLogin(next: boolean) {
    keptFailedLogin = next;
    setFailedLoginState(next);
  }

  function setMode(next: "in" | "up" | "code" | "forgot" | "reset-code" | "reset-password") {
    keptAuthMode = next;
    setModeState(next);
  }
  function setName(next: string) {
    keptName = next;
    setNameState(next);
  }
  function setEmail(next: string) {
    keptEmail = next;
    setEmailState(next);
  }
  function setPassword(next: string) {
    keptPassword = next;
    setPasswordState(next);
  }
  function setCode(next: string) {
    keptCode = next;
    setCodeState(next);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote("");
    try {
      await runSubmit();
    } catch {
      setNote(t("couldNotSendCode"));
    } finally {
      setBusy(false);
    }
  }

  async function runSubmit() {
    if (mode === "forgot") {
      const started = await requestPasswordCode({ data: { email } });
      setBusy(false);
      if (!started.ok) {
        setNote(started.reason === "missing" ? t("noAccount") : t("couldNotSendCode"));
        return;
      }
      setCode("");
      setSentAt(Date.now());
      setNote(t("resetCodeSent"));
      setMode("reset-code");
      return;
    }
    if (mode === "reset-code") {
      const confirmed = await confirmPasswordCode({ data: { email, code } });
      setBusy(false);
      if (!confirmed.ok) {
        setNote(t("wrongCode"));
        return;
      }
      setResetToken(confirmed.token);
      setNextPassword("");
      setConfirmPassword("");
      setNote("");
      setMode("reset-password");
      return;
    }
    if (mode === "reset-password") {
      if (nextPassword !== confirmPassword) {
        setBusy(false);
        setNote(t("passwordsDontMatch"));
        return;
      }
      const saved = await saveNewPassword({ data: { email, token: resetToken, password: nextPassword } });
      setBusy(false);
      if (!saved.ok) {
        setNote(saved.reason === "code" ? t("wrongCode") : t("couldNotSignIn"));
        return;
      }
      setPassword("");
      setNextPassword("");
      setConfirmPassword("");
      setResetToken("");
      setCode("");
      setNote(t("passwordUpdated"));
      setMode("in");
      return;
    }
    if (mode === "code") {
      const confirmed = await confirmSignup({ data: { email, code } });
      if (!confirmed.ok) {
        setBusy(false);
        setNote(
          confirmed.reason === "username" ? t("usernameTaken") : confirmed.reason === "email" ? t("emailTaken") : t("wrongCode"),
        );
        return;
      }
      const signedIn = await authClient.signIn.email({ email, password, callbackURL: "/" });
      setBusy(false);
      if (signedIn.error) {
        setNote(signedIn.error.message || t("couldNotSignIn"));
        return;
      }
      keptAuthMode = "in";
      keptPassword = "";
      keptCode = "";
      stayOnAccount();
      setNav("account");
      return;
    }
    if (mode === "up") {
      if (name.trim().length < 3) {
        setBusy(false);
        setNote(t("usernameShort"));
        return;
      }
      const started = await startSignup({
        data: { email, password, name: name.trim() || email.split("@")[0] || "User", origin: window.location.origin },
      });
      setBusy(false);
      if (!started.ok) {
        setNote(
          started.reason === "username"
            ? t("usernameTaken")
            : started.reason === "email"
              ? t("emailTaken")
              : started.reason === "send"
                ? t("couldNotSendCode")
                : t("couldNotSignIn"),
        );
        return;
      }
      setCode("");
      setSentAt(Date.now());
      setNote(t("enterCode"));
      setMode("code");
      return;
    }
    const result = await authClient.signIn.email({ email: adminEmail(email), password, callbackURL: "/" });
    setBusy(false);
    if (result.error) {
      setNote(result.error.message || t("couldNotSignIn"));
      setFailedLogin(true);
    } else {
      setFailedLogin(false);
      stayOnAccount();
      setNav("account");
    }
  }

  return (
    <div className={plain ? "relative w-full" : "relative mx-auto w-full max-w-sm rounded-3xl bg-surface p-5"}>
      {mode === "forgot" || mode === "reset-code" || mode === "reset-password" ? (
        <button
          type="button"
          aria-label={t("back")}
          onClick={() => {
            setMode("in");
            setNote("");
          }}
          className="absolute top-3 left-3 inline-flex size-10 items-center justify-center rounded-full"
        >
          <ChevronLeft className="size-6" />
        </button>
      ) : null}
      {plain ? null : <img src="/logo.png" alt="" className="mx-auto size-16 object-contain" />}
      <h2 className={`text-center text-xl font-semibold ${plain ? "" : "mt-3"}`}>
        {mode === "code"
          ? t("confirmEmail")
          : mode === "reset-code"
            ? t("confirmCode")
            : mode === "reset-password"
            ? t("newPassword")
            : mode === "forgot"
              ? t("forgotPassword")
              : mode === "up"
                ? t("createAccount")
                : t("logIn")}
      </h2>
      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
        {mode === "up" ? (
          <div>
            <div className="relative">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("username")}
                autoComplete="nickname"
                className="h-11 w-full rounded-2xl border border-line bg-canvas px-4 pr-11 text-base outline-none placeholder:text-muted"
              />
              {nameStatus === "wait" ? (
                <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted/70" />
              ) : nameStatus === "taken" || nameStatus === "short" ? (
                <X className="absolute top-1/2 right-3 size-5 -translate-y-1/2 text-[#ff3b30]" />
              ) : nameStatus === "free" ? (
                <Check className="absolute top-1/2 right-3 size-5 -translate-y-1/2 text-[#22c55e]" />
              ) : null}
            </div>
            {nameStatus === "taken" ? <p className="px-1 pt-1 text-xs text-[#ff3b30]">{t("usernameTaken")}</p> : null}
            {nameStatus === "short" ? <p className="px-1 pt-1 text-xs text-[#ff3b30]">{t("usernameShort")}</p> : null}
          </div>
        ) : null}
        {mode === "code" || mode === "reset-code" ? (
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("confirmationCode")}
            className="h-11 rounded-2xl border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
          />
        ) : mode === "reset-password" ? (
          <>
            <input
              type="password"
              required
              minLength={8}
              value={nextPassword}
              onChange={(e) => setNextPassword(e.target.value)}
              placeholder={t("newPassword")}
              autoComplete="new-password"
              className="h-11 rounded-2xl border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t("confirmPassword")}
              autoComplete="new-password"
              className="h-11 rounded-2xl border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
            />
          </>
        ) : (
          <>
            <input
              type={mode === "in" ? "text" : "email"}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("email")}
              autoComplete="username"
              className="h-11 rounded-2xl border border-line bg-canvas px-4 text-base outline-none placeholder:text-muted"
            />
            {mode === "forgot" ? null : (
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={mode === "up" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("password")}
                  autoComplete={mode === "up" ? "new-password" : "current-password"}
                  className="h-11 w-full rounded-2xl border border-line bg-canvas px-4 pr-11 text-base outline-none placeholder:text-muted"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((open) => !open)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-muted"
                >
                  {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            )}
          </>
        )}
        <button type="submit" disabled={busy || (mode === "up" && (nameStatus === "taken" || nameStatus === "short" || name.trim().length < 3))} className="k-brand h-11 rounded-full text-sm font-semibold">
          {busy
            ? t("pleaseWait")
            : mode === "code" || mode === "reset-code"
              ? t("confirmCode")
              : mode === "reset-password"
                ? t("savePassword")
                : mode === "forgot"
                  ? t("sendCode")
                  : mode === "up"
                    ? t("createAccount")
                    : t("logIn")}
        </button>
        {note ? <p className="text-center text-xs text-muted">{note}</p> : null}
        {mode === "in" && failedLogin ? (
          <button
            type="button"
            onClick={() => {
              setMode("forgot");
              setNote("");
            }}
            className="h-11 text-sm font-medium text-accent"
          >
            {t("forgotPassword")}
          </button>
        ) : null}
        {mode === "code" || mode === "reset-code" ? (
          <button
            type="button"
            disabled={busy || waitLeft > 0}
            onClick={() => {
              void (async () => {
                setBusy(true);
                setNote("");
                const started =
                  mode === "code"
                    ? await startSignup({
                        data: { email, password, name: name.trim() || email.split("@")[0] || "User", origin: window.location.origin },
                      })
                    : await requestPasswordCode({ data: { email } });
                setBusy(false);
                if (!started.ok) {
                  setNote(started.reason === "missing" ? t("noAccount") : t("couldNotSendCode"));
                  return;
                }
                setCode("");
                setSentAt(Date.now());
                setNote(mode === "code" ? t("enterCode") : t("resetCodeSent"));
              })();
            }}
            className="h-11 rounded-full bg-canvas text-sm font-semibold disabled:opacity-50"
          >
            {waitLeft > 0 ? t("sendAnotherIn", { seconds: String(waitLeft) }) : t("sendAnotherCode")}
          </button>
        ) : null}
      </form>
      <button
        type="button"
        onClick={() => {
          setMode(mode === "in" ? "up" : "in");
          setNote("");
        }}
        className="mt-3 h-11 w-full text-sm font-medium text-accent"
      >
        {mode === "in" ? t("needAccount") : t("haveAccount")}
      </button>
      {mode === "in" ? (
        <button
          type="button"
          onClick={() => {
            localStorage.setItem("kupidz-guest", "1");
            window.location.href = "/";
          }}
          className="mt-2 h-11 w-full text-sm font-medium text-muted"
        >
          Sign up as a guest
        </button>
      ) : null}
    </div>
  );
}

const CROP_FRAME = 425;
const CROP_CIRCLE = 325;

function cropJpeg(crop: { url: string; width: number; height: number; scale: number; x: number; y: number }) {
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const frame = CROP_FRAME;
      const circle = CROP_CIRCLE;
      const edge = (frame - circle) / 2;
      const size = 512;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not use that photo."));
        return;
      }
      const sx = (edge - crop.x) / crop.scale;
      const sy = (edge - crop.y) / crop.scale;
      const side = circle / crop.scale;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("Could not read that image."));
    img.src = crop.url;
  });
}

function PhotoCrop({
  crop,
  busy,
  onChange,
  onCancel,
  onSave,
}: {
  crop: { url: string; width: number; height: number; scale: number; x: number; y: number };
  busy: boolean;
  onChange: (next: { url: string; width: number; height: number; scale: number; x: number; y: number }) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const frame = CROP_FRAME;
  const circle = CROP_CIRCLE;
  const edge = (frame - circle) / 2;
  const base = Math.max(circle / crop.width, circle / crop.height);

  function clamp(next: typeof crop) {
    const w = next.width * next.scale;
    const h = next.height * next.scale;
    return {
      ...next,
      x: Math.min(edge, Math.max(edge + circle - w, next.x)),
      y: Math.min(edge, Math.max(edge + circle - h, next.y)),
    };
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
      <div className="w-full max-w-lg rounded-[28px] bg-surface p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label={t("back")} onClick={onCancel} className="inline-flex size-10 items-center justify-center rounded-full">
            <ChevronLeft className="size-6" />
          </button>
          <button type="button" disabled={busy} onClick={onSave} className="k-brand h-9 rounded-full px-4 text-sm font-semibold disabled:opacity-60">
            {busy ? t("saving") : t("apply")}
          </button>
        </div>
        <div
          className="relative mx-auto size-[425px] touch-none overflow-hidden rounded-[24px] bg-black"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { px: e.clientX, py: e.clientY, x: crop.x, y: crop.y };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            onChange(clamp({ ...crop, x: drag.current.x + (e.clientX - drag.current.px), y: drag.current.y + (e.clientY - drag.current.py) }));
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        >
          <img
            src={crop.url}
            alt=""
            draggable={false}
            className="absolute max-w-none select-none"
            style={{ left: crop.x, top: crop.y, width: crop.width * crop.scale, height: crop.height * crop.scale }}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(circle at center, transparent 161px, rgba(0,0,0,0.72) 163px)" }}
          />
          <div className="pointer-events-none absolute top-1/2 left-1/2 size-[325px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white" />
        </div>
        <input
          aria-label="Zoom"
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={crop.scale / base}
          onChange={(e) => {
            const scale = base * Number(e.target.value);
            const cx = frame / 2;
            const cy = frame / 2;
            onChange(clamp({
              ...crop,
              scale,
              x: cx - ((cx - crop.x) / crop.scale) * scale,
              y: cy - ((cy - crop.y) / crop.scale) * scale,
            }));
          }}
          className="mt-5 w-full"
        />
      </div>
    </div>
  );
}

