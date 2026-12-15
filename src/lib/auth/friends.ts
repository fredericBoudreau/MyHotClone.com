import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

export type PublicProfile = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  image: string | null;
  followers: number;
  following: number;
};

function cleanUsername(value: unknown) {
  return String(value ?? "").replace(/[^a-zA-Z0-9._]/g, "").slice(0, 30);
}

async function socialSql() {
  const { getSql } = await import("../db");
  const sql = await getSql();
  const slot = globalThis as typeof globalThis & { __kupidzSocial__?: Promise<void> };
  slot.__kupidzSocial__ ??= (async () => {
    await sql.query(
      `create table if not exists follow (
        follower_id text not null references "user"(id) on delete cascade,
        following_id text not null references "user"(id) on delete cascade,
        created_at timestamptz not null default now(),
        primary key (follower_id, following_id)
      )`,
    );
    await sql.query(
      `create table if not exists notification (
        id text primary key,
        user_id text not null references "user"(id) on delete cascade,
        actor_id text not null references "user"(id) on delete cascade,
        kind text not null,
        created_at timestamptz not null default now(),
        seen boolean not null default false
      )`,
    );
  })().catch((error) => {
    slot.__kupidzSocial__ = undefined;
    throw error;
  });
  await slot.__kupidzSocial__;
  await sql.query(
    `insert into notification (id, user_id, actor_id, kind, seen, created_at)
     select 'follow:' || follower_id || ':' || following_id, following_id, follower_id, 'follow', false, created_at
     from follow
     on conflict (id) do nothing`,
  );
  return sql;
}

async function countsFor(userId: string) {
  const sql = await socialSql();
  const rows = await sql.query<{ followers: number; following: number }>(
    `select
       (select count(*) from follow where following_id = $1) as followers,
       (select count(*) from follow where follower_id = $1) as following`,
    [userId],
  );
  return {
    followers: Number(rows[0]?.followers ?? 0),
    following: Number(rows[0]?.following ?? 0),
  };
}

export const loadProfile = createServerFn({ method: "GET" })
  .inputValidator((input: { username?: string; id?: string }) => ({
    username: cleanUsername(input?.username),
    id: String(input?.id ?? "").trim().slice(0, 64),
  }))
  .handler(async ({ data }): Promise<PublicProfile | null> => {
    if (!data.id && data.username.length < 3) return null;
    const sql = await socialSql();
    const rows = data.id
      ? await sql.query<{ id: string; name: string; displayName: string | null; bio: string | null; image: string | null }>(
          `select id, name, "displayName", bio, image from "user" where id = $1 limit 1`,
          [data.id],
        )
      : await sql.query<{ id: string; name: string; displayName: string | null; bio: string | null; image: string | null }>(
          `select id, name, "displayName", bio, image from "user" where lower(name) = lower($1) limit 1`,
          [data.username],
        );
    const row =
      rows[0] ??
      (data.username.length >= 3
        ? (
            await sql.query<{ id: string; name: string; displayName: string | null; bio: string | null; image: string | null }>(
              `select id, name, "displayName", bio, image from "user" where lower(name) = lower($1) limit 1`,
              [data.username],
            )
          )[0]
        : undefined);
    if (!row) return null;
    const counts = await countsFor(row.id);
    return {
      id: row.id,
      username: row.name,
      displayName: row.displayName || row.name,
      bio: row.bio || "",
      image: row.image,
      followers: counts.followers,
      following: counts.following,
    };
  });

export const loadFollow = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator((input: { username: string }) => ({ username: cleanUsername(input?.username) }))
  .handler(async ({ data, context }) => {
    const sql = await socialSql();
    const rows = await sql.query<{ id: string }>(`select id from "user" where lower(name) = lower($1) limit 1`, [data.username]);
    const target = rows[0]?.id;
    if (!target) return { following: false, followsYou: false, self: false };
    if (target === context.userId) return { following: false, followsYou: false, self: true };
    const edge = await sql.query<{ dir: string }>(
      `select 'out' as dir from follow where follower_id = $1 and following_id = $2
       union all
       select 'in' as dir from follow where follower_id = $2 and following_id = $1`,
      [context.userId, target],
    );
    return {
      following: edge.some((row) => row.dir === "out"),
      followsYou: edge.some((row) => row.dir === "in"),
      self: false,
    };
  });

export const setFollow = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { username: string; follow: boolean }) => ({
    username: cleanUsername(input?.username),
    follow: Boolean(input?.follow),
  }))
  .handler(async ({ data, context }) => {
    if (data.username.length < 3) return { ok: false as const };
    const sql = await socialSql();
    const rows = await sql.query<{ id: string }>(`select id from "user" where lower(name) = lower($1) limit 1`, [data.username]);
    const target = rows[0]?.id;
    if (!target || target === context.userId) return { ok: false as const };
    if (data.follow) {
      await sql.query(
        `insert into follow (follower_id, following_id) values ($1, $2) on conflict do nothing`,
        [context.userId, target],
      );
      await sql.query(
        `insert into notification (id, user_id, actor_id, kind, seen, created_at)
         values ($1, $2, $3, 'follow', false, now())
         on conflict (id) do update set seen = false, created_at = now(), kind = 'follow'`,
        [`follow:${context.userId}:${target}`, target, context.userId],
      );
    } else {
      await sql.query(`delete from follow where follower_id = $1 and following_id = $2`, [context.userId, target]);
    }
    const counts = await countsFor(target);
    return { ok: true as const, followers: counts.followers };
  });

export const loadMyCounts = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => countsFor(context.userId));

export type AppNote = {
  id: string;
  userId: string;
  kind: "follow" | "like" | "comment" | "message";
  seen: boolean;
  username: string;
  displayName: string;
  image: string | null;
  following: boolean;
};

export const loadNotifications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator((input: { offset?: number } | undefined) => ({
    offset: Math.max(0, Math.min(500, Number(input?.offset) || 0)),
  }))
  .handler(async ({ data, context }): Promise<{ notes: AppNote[]; more: boolean }> => {
    const sql = await socialSql();
    const rows = await sql.query<{ id: string; actor_id: string; kind: string; seen: boolean; name: string; displayName: string | null; image: string | null; following: boolean }>(
      `select n.id, n.actor_id, n.kind, n.seen, u.name, u."displayName", u.image,
              exists(select 1 from follow f where f.follower_id = $1 and f.following_id = n.actor_id) as following
       from notification n
       join "user" u on u.id = n.actor_id
       where n.user_id = $1 and n.kind <> 'message'
       order by n.created_at desc
       limit 11 offset $2`,
      [context.userId, data.offset],
    );
    const page = rows.slice(0, 10);
    return {
      more: rows.length > 10,
      notes: page
        .filter((row) => row.kind === "follow" || row.kind === "like" || row.kind === "comment" || row.kind === "message")
        .map((row) => ({
          id: row.id,
          userId: row.actor_id,
          kind: row.kind as AppNote["kind"],
          seen: row.seen === true || row.seen === ("t" as unknown) || row.seen === ("true" as unknown),
          username: row.name,
          displayName: row.displayName || row.name,
          image: row.image,
          following: row.following === true || row.following === ("t" as unknown) || row.following === ("true" as unknown),
        })),
    };
  });

export const markNotificationsSeen = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { skip?: string } | undefined) => ({ skip: input?.skip === "message" ? "message" : "" }))
  .handler(async ({ data, context }) => {
    const sql = await socialSql();
    if (data.skip) {
      await sql.query(`update notification set seen = true where user_id = $1 and seen = false and kind <> $2`, [context.userId, data.skip]);
    } else {
      await sql.query(`update notification set seen = true where user_id = $1 and seen = false`, [context.userId]);
    }
    return { ok: true as const };
  });

export type FollowPerson = {
  id: string;
  username: string;
  displayName: string;
  image: string | null;
  following: boolean;
  followsYou: boolean;
};

function flag(value: unknown) {
  return value === true || value === "t" || value === "true";
}

export const listFollowPeople = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator((input: { userId?: string; username?: string; kind?: string }) => ({
    userId: String(input?.userId ?? "").trim().slice(0, 64),
    username: cleanUsername(input?.username),
    kind: input?.kind === "following" ? ("following" as const) : ("followers" as const),
  }))
  .handler(async ({ data, context }): Promise<FollowPerson[]> => {
    const sql = await socialSql();
    let target = data.userId;
    if (!target && data.username.length >= 3) {
      const found = await sql.query<{ id: string }>(`select id from "user" where lower(name) = lower($1) limit 1`, [data.username]);
      target = found[0]?.id ?? "";
    }
    if (!target) return [];
    const rows = await sql.query<{ id: string; name: string; displayName: string | null; image: string | null; following: unknown; follows_you: unknown }>(
      data.kind === "followers"
        ? `select u.id, u.name, u."displayName", u.image,
              exists(select 1 from follow f where f.follower_id = $2 and f.following_id = u.id) as following,
              exists(select 1 from follow f where f.follower_id = u.id and f.following_id = $2) as follows_you
           from follow edge
           join "user" u on u.id = edge.follower_id
           where edge.following_id = $1
           order by edge.created_at desc
           limit 200`
        : `select u.id, u.name, u."displayName", u.image,
              exists(select 1 from follow f where f.follower_id = $2 and f.following_id = u.id) as following,
              exists(select 1 from follow f where f.follower_id = u.id and f.following_id = $2) as follows_you
           from follow edge
           join "user" u on u.id = edge.following_id
           where edge.follower_id = $1
           order by edge.created_at desc
           limit 200`,
      [target, context.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      username: row.name,
      displayName: row.displayName || row.name,
      image: row.image,
      following: flag(row.following),
      followsYou: flag(row.follows_you),
    }));
  });

export const listFollowing = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<string[]> => {
    const sql = await socialSql();
    const rows = await sql.query<{ name: string }>(
      `select u.name from follow f join "user" u on u.id = f.following_id where f.follower_id = $1 order by u.name`,
      [context.userId],
    );
    return rows.map((row) => row.name);
  });

export const listFriends = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ id: string; username: string; displayName: string; image: string | null }[]> => {
    const sql = await socialSql();
    const rows = await sql.query<{ id: string; name: string; displayName: string | null; image: string | null }>(
      `select u.id, u.name, u."displayName", u.image
       from follow mine
       join follow theirs on theirs.follower_id = mine.following_id and theirs.following_id = mine.follower_id
       join "user" u on u.id = mine.following_id
       where mine.follower_id = $1
       order by u.name
       limit 40`,
      [context.userId],
    );
    return rows.map((row) => ({
      id: row.id,
      username: row.name,
      displayName: row.displayName || row.name,
      image: row.image,
    }));
  });
