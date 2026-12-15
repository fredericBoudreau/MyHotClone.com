import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, Link2, QrCode, X } from "lucide-react";
import { listFollowPeople, loadFollow, loadProfile, setFollow, type FollowPerson, type PublicProfile } from "@/lib/auth/friends";
import { openDm } from "@/lib/messenger/dm-store";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useI18n } from "@/lib/i18n";
import { useMessenger } from "@/lib/messenger/store";

export function profileLink(username: string, userId: string) {
  return `https://kupidz.com/?u=${encodeURIComponent(username)}&id=${encodeURIComponent(userId)}`;
}

export function ProfileQr({ username, userId }: { username: string; userId: string }) {
  const link = username && userId ? profileLink(username, userId) : "";
  const [qr, setQr] = useState("");
  useEffect(() => {
    if (!link) return;
    let alive = true;
    void import("qrcode").then(async (mod) => {
      const size = 560;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const api = mod.default?.create ? mod.default : mod;
      if (ctx && api.create) {
        try {
          const logo = await loadImage("/logo.jpg?v=2");
          const symbol = api.create(link, { errorCorrectionLevel: "H" });
          paintQr(ctx, symbol.modules, logo, size);
        } catch {
          // The code still scans without the mark.
        }
      }
      if (alive) setQr(canvas.toDataURL("image/png"));
    });
    return () => {
      alive = false;
    };
  }, [link]);
  return qr ? <img src={qr} alt="" className="size-64" /> : <div className="size-64 animate-pulse rounded-xl bg-zinc-100" />;
}

function blackMark(image: HTMLImageElement, size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.drawImage(image, 0, 0, size, size);
  const frame = ctx.getImageData(0, 0, size, size);
  const px = frame.data;
  const on = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const p = i * 4;
    const r = px[p];
    const g = px[p + 1];
    const b = px[p + 2];
    if (b > 145 && g > 165 && r > 165) on[i] = 1;
  }
  const thick = new Uint8Array(size * size);
  const grow = 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!on[y * size + x]) continue;
      for (let dy = -grow; dy <= grow; dy++) {
        for (let dx = -grow; dx <= grow; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
          if (dx * dx + dy * dy <= grow * grow) thick[yy * size + xx] = 1;
        }
      }
    }
  }
  for (let i = 0; i < size * size; i++) {
    const p = i * 4;
    px[p] = 17;
    px[p + 1] = 17;
    px[p + 2] = 20;
    px[p + 3] = thick[i] ? 255 : 0;
  }
  ctx.putImageData(frame, 0, 0);
  return canvas;
}

function dilate(src: Uint8Array, size: number, radius: number) {
  const out = new Uint8Array(src);
  const r2 = radius * radius;
  for (let i = 0; i < src.length; i++) {
    if (!src[i]) continue;
    const x = i % size;
    const y = (i / size) | 0;
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(size - 1, y + radius);
    const x1 = Math.max(0, x - radius);
    const x2 = Math.min(size - 1, x + radius);
    for (let yy = y1; yy <= y2; yy++) {
      for (let xx = x1; xx <= x2; xx++) {
        const dx = xx - x;
        const dy = yy - y;
        if (dx * dx + dy * dy <= r2) out[yy * size + xx] = 1;
      }
    }
  }
  return out;
}

function floodInside(wall: Uint8Array, size: number) {
  const seen = new Uint8Array(size * size);
  let start = ((size / 2) | 0) * size + ((size / 2) | 0);
  if (wall[start]) {
    start = -1;
    for (let r = 1; r < 24 && start < 0; r++) {
      for (let dy = -r; dy <= r && start < 0; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = ((size / 2) | 0) + dx;
          const y = ((size / 2) | 0) + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const p = y * size + x;
          if (!wall[p]) {
            start = p;
            break;
          }
        }
      }
    }
  }
  if (start < 0) return seen;
  const q = [start];
  seen[start] = 1;
  for (let i = 0; i < q.length; i++) {
    const p = q[i];
    const x = p % size;
    const y = (p / size) | 0;
    if (x > 0 && !wall[p - 1] && !seen[p - 1]) {
      seen[p - 1] = 1;
      q.push(p - 1);
    }
    if (x + 1 < size && !wall[p + 1] && !seen[p + 1]) {
      seen[p + 1] = 1;
      q.push(p + 1);
    }
    if (y > 0 && !wall[p - size] && !seen[p - size]) {
      seen[p - size] = 1;
      q.push(p - size);
    }
    if (y + 1 < size && !wall[p + size] && !seen[p + size]) {
      seen[p + size] = 1;
      q.push(p + size);
    }
  }
  return seen;
}

function logoMask(image: HTMLImageElement, mark: number, ox: number, oy: number, qrSize: number) {
  const sample = document.createElement("canvas");
  sample.width = mark;
  sample.height = mark;
  const sctx = sample.getContext("2d");
  const mask = new Uint8Array(qrSize * qrSize);
  if (!sctx) return mask;
  sctx.drawImage(image, 0, 0, mark, mark);
  const data = sctx.getImageData(0, 0, mark, mark).data;
  const wall = new Uint8Array(mark * mark);
  for (let i = 0; i < mark * mark; i++) {
    const p = i * 4;
    if (data[p + 2] > 140 && data[p + 1] > 160 && data[p] > 160) wall[i] = 1;
  }
  const solid = dilate(wall, mark, 3);
  const inside = floodInside(solid, mark);
  let count = 0;
  for (let i = 0; i < inside.length; i++) if (inside[i]) count++;
  const sealed = count > mark * mark * 0.06 && count < mark * mark * 0.7;
  for (let yy = 0; yy < mark; yy++) {
    for (let xx = 0; xx < mark; xx++) {
      const i = yy * mark + xx;
      if (solid[i] || (sealed && inside[i])) mask[(oy + yy) * qrSize + (ox + xx)] = 1;
    }
  }
  return mask;
}

function dotShouldSkip(dist: Int16Array, size: number, cx: number, cy: number, col: number, row: number) {
  const x = Math.round(cx);
  const y = Math.round(cy);
  if (x < 0 || y < 0 || x >= size || y >= size) return false;
  const d = dist[y * size + x];
  if (d < 0) return false;
  const minGap = 9;
  if (d <= minGap) return true;
  const gx = Math.floor(col / 2);
  const gy = Math.floor(row / 2);
  let n = (gx * 374761393 + gy * 668265263) | 0;
  n = Math.imul(n ^ (n >> 13), 1274126177);
  const noise = ((n ^ (n >> 16)) >>> 0) / 4294967295;
  const reach = minGap + 4 + noise * 28;
  return noise > 0.38 && d <= reach;
}

function drawFinder(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number) {
  const s = cell * 7;
  const box = (px: number, py: number, w: number, h: number, r: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(px + r, py);
    ctx.arcTo(px + w, py, px + w, py + h, r);
    ctx.arcTo(px + w, py + h, px, py + h, r);
    ctx.arcTo(px, py + h, px, py, r);
    ctx.arcTo(px, py, px + w, py, r);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  box(x, y, s, s, cell * 1.5, "#111114");
  box(x + cell, y + cell, s - cell * 2, s - cell * 2, cell * 0.9, "#ffffff");
  box(x + cell * 2, y + cell * 2, cell * 3, cell * 3, cell * 0.7, "#111114");
}

function paintQr(ctx: CanvasRenderingContext2D, modules: { size: number; get: (r: number, c: number) => number; isReserved: (r: number, c: number) => number }, logo: HTMLImageElement, size: number) {
  const n = modules.size;
  const quiet = 2;
  const cell = size / (n + quiet * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  const mark = Math.round(size * 0.36);
  const ox = Math.round((size - mark) / 2);
  const oy = Math.round((size - mark) / 2);
  const mask = logoMask(logo, mark, ox, oy, size);
  const dist = new Int16Array(size * size);
  dist.fill(-1);
  const q: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    dist[i] = 0;
    q.push(i);
  }
  for (let i = 0; i < q.length; i++) {
    const p = q[i];
    if (dist[p] >= 48) continue;
    const x = p % size;
    const y = (p / size) | 0;
    const next = [x > 0 ? p - 1 : -1, x + 1 < size ? p + 1 : -1, y > 0 ? p - size : -1, y + 1 < size ? p + size : -1];
    for (const step of next) {
      if (step < 0 || dist[step] !== -1) continue;
      dist[step] = dist[p] + 1;
      q.push(step);
    }
  }
  const finder = (r: number, c: number) => (r <= 6 && c <= 6) || (r <= 6 && c >= n - 7) || (c <= 6 && r >= n - 7);
  drawFinder(ctx, quiet * cell, quiet * cell, cell);
  drawFinder(ctx, (quiet + n - 7) * cell, quiet * cell, cell);
  drawFinder(ctx, quiet * cell, (quiet + n - 7) * cell, cell);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!modules.get(r, c) || finder(r, c)) continue;
      const cx = (quiet + c + 0.5) * cell;
      const cy = (quiet + r + 0.5) * cell;
      if (dotShouldSkip(dist, size, cx, cy, c, r)) continue;
      const dot = r === 6 || c === 6 || modules.isReserved(r, c);
      ctx.beginPath();
      ctx.fillStyle = "#111114";
      if (dot) ctx.arc(cx, cy, cell * 0.46, 0, Math.PI * 2);
      else ctx.arc(cx, cy, cell * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.drawImage(blackMark(logo, mark), ox, oy);
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("logo"));
    image.src = src;
  });
}

export function SharePopup({ onClose }: { onClose: () => void }) {
  const { user } = useCurrentUserState();
  const { t } = useI18n();
  const username = user?.username ?? "";
  const link = username && user?.id ? profileLink(username, user.id) : "";
  const [qr, setQr] = useState("");
  const [showQr, setShowQr] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!link || !showQr || qr) return;
    let alive = true;
    void import("qrcode").then(async (mod) => {
      const size = 560;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const api = mod.default?.create ? mod.default : mod;
      if (ctx && api.create) {
        try {
          const logo = await loadImage("/logo.jpg?v=2");
          const symbol = api.create(link, { errorCorrectionLevel: "H" });
          paintQr(ctx, symbol.modules, logo, size);
        } catch {
          // The code still scans without the mark.
        }
      }
      if (alive) setQr(canvas.toDataURL("image/png"));
    });
    return () => {
      alive = false;
    };
  }, [link, showQr, qr]);

  async function remember() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setNote(t("linkCopied"));
    } catch {
      setNote(link);
    }
    window.setTimeout(() => setNote(""), 2000);
  }

  function open(url: string) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function shareTo(target: "snapchat" | "messenger" | "facebook" | "instagram") {
    if (!link) return;
    const encoded = encodeURIComponent(link);
    if (target === "facebook") {
      open(`https://www.facebook.com/sharer/sharer.php?u=${encoded}`);
      return;
    }
    if (target === "snapchat") {
      open(`https://www.snapchat.com/share?link=${encoded}`);
      return;
    }
    if (target === "messenger") {
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (mobile) {
        window.location.href = `fb-messenger://share/?link=${encoded}`;
        return;
      }
      if (navigator.share) {
        try {
          await navigator.share({ title: "MyHotClone", url: link });
          return;
        } catch {
          /* dismissed */
        }
      }
      open(`https://www.facebook.com/sharer/sharer.php?u=${encoded}`);
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: "MyHotClone", text: username, url: link });
        return;
      } catch {
        /* dismissed */
      }
    }
    await remember();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-sm rounded-3xl bg-canvas px-5 pt-4 pb-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-base font-semibold">{username ? `@${username}` : t("findFriends")}</p>
          <button type="button" aria-label={t("back")} onClick={onClose} className="inline-flex size-9 items-center justify-center rounded-full">
            <X className="size-5" />
          </button>
        </div>
        {username ? (
          <>
            <div className="mt-5 flex items-center justify-between">
              <IconButton label="Snapchat" onClick={() => void shareTo("snapchat")} className="bg-[#FFFC00] text-black"><SnapIcon /></IconButton>
              <IconButton label="Messenger" onClick={() => void shareTo("messenger")} className="bg-[#0084FF] text-white"><MessengerIcon /></IconButton>
              <IconButton label="Facebook" onClick={() => void shareTo("facebook")} className="bg-[#1877F2] text-white"><FacebookIcon /></IconButton>
              <IconButton label="Instagram" onClick={() => void shareTo("instagram")} className="bg-gradient-to-br from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] text-white"><InstagramIcon /></IconButton>
              <IconButton label={note === t("linkCopied") ? t("linkCopied") : t("copyLink")} onClick={() => void remember()} className="bg-surface text-ink"><Link2 className="size-5" /></IconButton>
              <IconButton label="QR" onClick={() => setShowQr((open) => !open)} className="bg-surface text-ink"><QrCode className="size-5" /></IconButton>
            </div>
            {showQr ? (
              <div className="mx-auto mt-5 w-fit rounded-2xl bg-white p-3">
                {qr ? <img src={qr} alt="" className="size-52" /> : <div className="size-52 animate-pulse rounded-xl bg-zinc-100" />}
              </div>
            ) : null}
          </>
        ) : (
          <p className="mt-4 text-center text-sm text-muted">{t("setUsernameFirst")}</p>
        )}
      </div>
    </div>
  );
}

function IconButton({ label, onClick, className, children }: { label: string; onClick: () => void; className: string; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`inline-flex size-12 items-center justify-center rounded-full ${className}`}>
      {children}
    </button>
  );
}

function SnapIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      <path d="M12 3.2c2.2 0 3.6 1.6 3.6 3.8v1.2c.8-.2 1.5.2 1.8.8.2.5 0 1-.4 1.3.5.2.9.7.8 1.3-.1.6-.7 1-1.3 1 .1.4 0 .8-.2 1.1.6.3 1 .8.8 1.4-.3.8-1.4 1.2-2.4 1.1-.2.7-.8 1.3-1.7 1.6-.8.3-1.6.2-2 .1-.4.1-1.2.2-2-.1-.9-.3-1.5-.9-1.7-1.6-1 .1-2.1-.3-2.4-1.1-.2-.6.2-1.1.8-1.4-.2-.3-.3-.7-.2-1.1-.6 0-1.2-.4-1.3-1-.1-.6.3-1.1.8-1.3-.4-.3-.6-.8-.4-1.3.3-.6 1-.9 1.8-.8V7c0-2.2 1.4-3.8 3.6-3.8Z" />
    </svg>
  );
}

function MessengerIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      <path d="M12 3.5C7.3 3.5 3.5 7 3.5 11.4c0 2.5 1.2 4.7 3.2 6.1V20.5l2.9-1.6c.8.2 1.6.3 2.4.3 4.7 0 8.5-3.5 8.5-7.8S16.7 3.5 12 3.5Zm.9 10.5-2.2-2.3-4.2 2.3 4.6-4.9 2.2 2.3 4.2-2.3-4.6 4.9Z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      <path d="M14.2 20.5v-7.1h2.4l.4-2.8h-2.8V8.8c0-.8.2-1.4 1.4-1.4H17V4.9c-.3 0-1.1-.1-2.1-.1-2.1 0-3.5 1.3-3.5 3.6v2.2H8.8v2.8h2.6v7.1h2.8Z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="5" />
      <circle cx="12" cy="12" r="3.5" />
      <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function FollowList({
  userId,
  username,
  kind,
  followers,
  following,
  onClose,
}: {
  userId: string;
  username: string;
  kind: "followers" | "following";
  followers: number;
  following: number;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { user } = useCurrentUserState();
  const setViewing = useMessenger((s) => s.setViewing);
  const setNav = useMessenger((s) => s.setNav);
  const [tab, setTab] = useState(kind);
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState({ followers, following });
  const [lists, setLists] = useState<{ followers: FollowPerson[] | null; following: FollowPerson[] | null }>({ followers: null, following: null });
  const [busy, setBusy] = useState("");
  const people = lists[tab];
  const q = query.trim().toLowerCase();
  const shown = (people ?? []).filter((person) => !q || person.displayName.toLowerCase().includes(q) || person.username.toLowerCase().includes(q));

  useEffect(() => {
    setCounts({ followers, following });
  }, [followers, following]);

  useEffect(() => {
    let alive = true;
    void listFollowPeople({ data: { userId, username, kind: tab } })
      .then((rows) => {
        if (alive) setLists((current) => ({ ...current, [tab]: rows }));
      })
      .catch(() => {
        if (alive) setLists((current) => ({ ...current, [tab]: current[tab] ?? [] }));
      });
    return () => {
      alive = false;
    };
  }, [userId, username, tab]);

  async function toggle(person: FollowPerson) {
    if (busy) return;
    setBusy(person.id);
    const next = !person.following;
    try {
      const saved = await setFollow({ data: { username: person.username, follow: next } });
      if (saved.ok) {
        setLists((current) => ({
          followers: current.followers?.map((row) => (row.id === person.id ? { ...row, following: next } : row)) ?? current.followers,
          following: current.following?.map((row) => (row.id === person.id ? { ...row, following: next } : row)) ?? current.following,
        }));
        if (user?.id === userId) {
          setCounts((current) => ({ ...current, following: Math.max(0, current.following + (next ? 1 : -1)) }));
        }
      }
    } catch {
      /* keep the button as it was */
    }
    setBusy("");
  }

  function open(person: FollowPerson) {
    if (user?.id === person.id) {
      setViewing(null);
      setNav("account");
      return;
    }
    setViewing(person.username, person.id);
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
      <div className="grid h-14 grid-cols-[2.5rem_1fr_2.5rem] items-center px-2">
        <button type="button" aria-label={t("back")} onClick={onClose} className="inline-flex size-10 items-center justify-center">
          <ChevronLeft className="size-6" />
        </button>
        <h1 className="truncate text-center text-base font-semibold">@{username}</h1>
        <span />
      </div>
      <div className="relative flex border-b border-line">
        <button type="button" onClick={() => setTab("following")} className={`h-11 flex-1 text-sm ${tab === "following" ? "font-semibold" : "font-medium text-muted"}`}>
          {t("following")} {counts.following}
        </button>
        <button type="button" onClick={() => setTab("followers")} className={`h-11 flex-1 text-sm ${tab === "followers" ? "font-semibold" : "font-medium text-muted"}`}>
          {t("followers")} {counts.followers}
        </button>
        <span className={`pointer-events-none absolute bottom-0 left-0 h-0.5 w-1/2 transition-transform duration-200 ease-out ${tab === "followers" ? "translate-x-full" : ""}`}>
          <span className="mx-auto block h-full w-24 bg-ink" />
        </span>
      </div>
      <label className="mx-4 mt-3 flex h-10 items-center rounded-lg bg-canvas px-3 text-sm text-muted">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("search")}
          className="h-full w-full bg-transparent text-ink outline-none placeholder:text-muted"
        />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto pt-2">
        {people === null ? (
          <div className="mx-4 mt-4 h-24 animate-pulse rounded-2xl bg-canvas" />
        ) : shown.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-muted">{tab === "followers" ? t("noFollowersYet") : t("noFollowing")}</p>
        ) : (
          shown.map((person) => (
            <div key={person.id} className="flex items-center gap-3 px-4 py-2.5">
              <button type="button" onClick={() => open(person)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <img src={person.image || "/default-avatar.png"} alt="" className="size-12 shrink-0 rounded-full object-cover" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{person.displayName}</span>
                  <span className="block truncate text-sm text-muted">@{person.username}</span>
                </span>
              </button>
              {user?.id === person.id ? null : (
                <button
                  type="button"
                  disabled={busy === person.id}
                  onClick={() => void toggle(person)}
                  className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${person.following ? "border border-line bg-surface text-ink" : "k-brand"}`}
                >
                  {person.following ? t("followingBtn") : person.followsYou ? t("followBack") : t("follow")}
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export function FriendProfile({ username, userId }: { username: string; userId?: string }) {
  const { t } = useI18n();
  const { user } = useCurrentUserState();
  const setNav = useMessenger((s) => s.setNav);
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined);
  const [following, setFollowing] = useState(false);
  const [followsYou, setFollowsYou] = useState(false);
  const [self, setSelf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needFollow, setNeedFollow] = useState(false);
  const [needLogin, setNeedLogin] = useState(false);
  const [list, setList] = useState<null | "followers" | "following">(null);

  useEffect(() => {
    setList(null);
  }, [username, userId]);

  useEffect(() => {
    let alive = true;
    setProfile(undefined);
    void loadProfile({ data: { username, id: userId || "" } }).then((found) => {
      if (alive) setProfile(found);
    });
    return () => {
      alive = false;
    };
  }, [username, userId]);

  useEffect(() => {
    if (!user || !profile) return;
    let alive = true;
    void loadFollow({ data: { username: profile.username } })
      .then((state) => {
        if (!alive) return;
        setFollowing(state.following);
        setFollowsYou(state.followsYou);
        setSelf(state.self);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user?.id, profile?.username]);

  async function toggleFollow() {
    if (!profile) return;
    if (!user) {
      setNeedLogin(true);
      return;
    }
    setBusy(true);
    const next = !following;
    try {
      const saved = await setFollow({ data: { username: profile.username, follow: next } });
      if (saved.ok) {
        setFollowing(next);
        setProfile((current) => (current ? { ...current, followers: saved.followers } : current));
      }
    } catch {
      /* keep the previous follow state */
    }
    setBusy(false);
  }

  if (profile === undefined) {
    return <div className="mx-auto mt-10 h-40 w-full max-w-lg animate-pulse rounded-3xl bg-surface" />;
  }
  if (!profile) {
    return <p className="px-6 py-16 text-center text-sm text-muted">{t("profileMissing")}</p>;
  }
  if (list) {
    return <FollowList userId={profile.id} username={profile.username} kind={list} followers={profile.followers} following={profile.following} onClose={() => setList(null)} />;
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-canvas">
      <div className="mx-auto hidden w-full max-w-6xl justify-end gap-8 p-6 md:flex">
        <div className="min-w-0 flex-1">
          <div className="flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none]" />
        </div>
        <div className="ml-auto -mr-2 mt-4 w-80 shrink-0 self-start rounded-2xl border border-line bg-surface p-3 pb-80 text-center">
          <img src={profile.image || "/default-avatar.png"} alt="" className="mx-auto size-24 rounded-full object-cover" />
          <p className="mt-2 text-sm font-semibold text-[#FFC000]">Level 1</p>
          <p className="mt-2 text-lg font-bold">{profile.displayName}</p>
          <p className="text-sm text-muted">@{profile.username}</p>
          <p className="mt-2 text-sm">{profile.bio || "Official profile"}</p>
          <div className="mt-2 space-y-1 text-left text-sm text-muted">
            <p>Active now</p>
          </div>
          <div className="mt-2 flex justify-around border-t border-line pt-2">
            <button type="button" onClick={() => setList("followers")}>
              <p className="text-lg font-semibold">{profile.followers}</p>
              <p className="text-xs text-muted">Followers</p>
            </button>
            <button type="button" onClick={() => setList("following")}>
              <p className="text-lg font-semibold">{profile.following}</p>
              <p className="text-xs text-muted">Following</p>
            </button>
          </div>
          {self ? null : (
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleFollow()}
                className={`h-10 flex-1 rounded-full text-sm font-semibold ${following ? "border border-line bg-canvas" : "bg-[#FFC000] text-black"}`}
              >
                {following ? "Unfollow" : "Follow"}
              </button>
              <button
                type="button"
                onClick={() => openDm({ id: profile.id, name: profile.displayName, username: profile.username, image: profile.image })}
                className="h-10 flex-1 rounded-full border border-line text-sm font-semibold"
              >
                Message
              </button>
            </div>
          )}
          {needLogin ? (
            <button type="button" onClick={() => setNav("account")} className="mt-3 text-sm font-medium text-accent">
              {t("logIn")}
            </button>
          ) : null}
        </div>
      </div>
      {needFollow ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-surface p-5 text-center">
            <p className="text-base font-semibold">Subscribe to message</p>
            <p className="mt-1 text-sm text-muted">You need to follow this account to send messages.</p>
            <button type="button" onClick={() => setNeedFollow(false)} className="mt-4 h-11 w-full rounded-full bg-accent text-sm font-semibold text-white">OK</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
