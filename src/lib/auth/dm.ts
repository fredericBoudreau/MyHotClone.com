import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

export type DmInboxItem = {
  id: string;
  name: string;
  username: string;
  image: string | null;
  lastText: string;
  lastAt: number;
  unread: number;
  lastMine: boolean;
  lastSeen: boolean;
};

export type DmMessage = {
  id: string;
  mine: boolean;
  text: string;
  at: number;
  seen: boolean;
};

function timeOf(value: unknown) {
  if (value instanceof Date) return value.getTime();
  const n = new Date(String(value ?? "")).getTime();
  return Number.isFinite(n) ? n : Date.now();
}

async function dmSql() {
  const { getSql } = await import("../db");
  const sql = await getSql();
  const slot = globalThis as typeof globalThis & { __kupidzDm__?: Promise<void> };
  slot.__kupidzDm__ ??= sql
    .query(
      `create table if not exists direct_message (
        id text primary key,
        sender_id text not null references "user"(id) on delete cascade,
        recipient_id text not null references "user"(id) on delete cascade,
        body text not null,
        created_at timestamptz not null default now(),
        seen_at timestamptz
      )`,
    )
    .then(() => undefined)
    .catch((error) => {
      slot.__kupidzDm__ = undefined;
      throw error;
    });
  await slot.__kupidzDm__;
  return sql;
}

export const clearAllDms = createServerFn({ method: "POST" }).handler(async () => {
  const sql = await dmSql();
  await sql`delete from direct_message`;
  return { ok: true };
});

export const loadInbox = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<DmInboxItem[]> => {
    const sql = await dmSql();
    const rows = await sql.query<{
      peer_id: string;
      body: string;
      created_at: unknown;
      sender_id: string;
      seen_at: unknown;
      name: string;
      displayName: string | null;
      image: string | null;
      unread: number;
    }>(
      `with mine as (
         select case when sender_id = $1 then recipient_id else sender_id end as peer_id,
                sender_id, body, created_at, seen_at
         from direct_message
         where sender_id = $1 or recipient_id = $1
       ),
       latest as (
         select distinct on (peer_id) peer_id, sender_id, body, created_at, seen_at
         from mine
         order by peer_id, created_at desc
       )
       select l.peer_id, l.body, l.created_at, l.sender_id, l.seen_at,
              u.name, u."displayName", u.image,
              (select count(*) from direct_message d
                where d.recipient_id = $1 and d.sender_id = l.peer_id and d.seen_at is null) as unread
       from latest l
       join "user" u on u.id = l.peer_id
       order by l.created_at desc
       limit 100`,
      [context.userId],
    );
    return rows.map((row) => ({
      id: row.peer_id,
      name: row.displayName || row.name,
      username: row.name,
      image: row.image,
      lastText: row.body,
      lastAt: timeOf(row.created_at),
      unread: Number(row.unread ?? 0),
      lastMine: row.sender_id === context.userId,
      lastSeen: row.seen_at != null,
    }));
  });

export const loadThread = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator((input: { userId: string }) => ({ userId: String(input?.userId ?? "").slice(0, 64) }))
  .handler(async ({ data, context }): Promise<DmMessage[]> => {
    if (!data.userId || data.userId === context.userId) return [];
    const sql = await dmSql();
    const rows = await sql.query<{ id: string; sender_id: string; body: string; created_at: unknown; seen_at: unknown }>(
      `select id, sender_id, body, created_at, seen_at
       from direct_message
       where (sender_id = $1 and recipient_id = $2) or (sender_id = $2 and recipient_id = $1)
       order by created_at asc
       limit 300`,
      [context.userId, data.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      mine: row.sender_id === context.userId,
      text: row.body,
      at: timeOf(row.created_at),
      seen: row.seen_at != null,
    }));
  });

export const sendDm = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { userId: string; text: string }) => ({
    userId: String(input?.userId ?? "").slice(0, 64),
    text: String(input?.text ?? "").trim().slice(0, 2000),
  }))
  .handler(async ({ data, context }) => {
    if (!data.userId || !data.text || data.userId === context.userId) return { ok: false as const };
    const sql = await dmSql();
    const following = await sql.query<{ id: string }>(
      `select id from follow where follower_id = $1 and following_id = $2 limit 1`,
      [context.userId, data.userId],
    );
    if (!following[0]) return { ok: false as const, reason: "not_following" };
    const found = await sql.query<{ id: string }>(`select id from "user" where id = $1 limit 1`, [data.userId]);
    if (!found[0]) return { ok: false as const };
    const id = `dm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await sql.query(
      `insert into direct_message (id, sender_id, recipient_id, body) values ($1, $2, $3, $4)`,
      [id, context.userId, data.userId, data.text],
    );
    return { ok: true as const, id };
  });

export const markThreadSeen = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { userId: string }) => ({ userId: String(input?.userId ?? "").slice(0, 64) }))
  .handler(async ({ data, context }) => {
    if (!data.userId || data.userId === context.userId) return { ok: false as const };
    const sql = await dmSql();
    await sql.query(
      `update direct_message set seen_at = now()
       where recipient_id = $1 and sender_id = $2 and seen_at is null`,
      [context.userId, data.userId],
    );
    return { ok: true as const };
  });
