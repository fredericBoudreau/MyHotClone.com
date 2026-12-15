import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

async function commentSql() {
  const { getSql } = await import("../db");
  const sql = await getSql();
  await sql.query(
    `create table if not exists post_comment (
      id text primary key,
      post_id text not null,
      user_id text not null references "user"(id) on delete cascade,
      parent_id text,
      body text not null,
      likes integer not null default 0,
      created_at timestamptz not null default now()
    )`,
  );
  return sql;
}

export const loadComments = createServerFn({ method: "GET" })
  .inputValidator((input: { postId: string }) => ({ postId: String(input?.postId ?? "") }))
  .handler(async ({ data }) => {
    if (!data.postId) return [];
    const sql = await commentSql();
    const rows = await sql.query<{ id: string; user_id: string; parent_id: string | null; body: string; likes: number; created_at: string; name: string }>(
      `select c.id, c.user_id, c.parent_id, c.body, c.likes, c.created_at, u.name
       from post_comment c
       join "user" u on u.id = c.user_id
       where c.post_id = $1
       order by c.created_at asc`,
      [data.postId],
    );
    return rows;
  });

export const addComment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { postId: string; body: string; parentId?: string }) => ({
    postId: String(input?.postId ?? ""),
    body: String(input?.body ?? "").trim().slice(0, 500),
    parentId: input?.parentId ? String(input.parentId) : null,
  }))
  .handler(async ({ data, context }) => {
    if (!data.postId || !data.body) return { ok: false as const };
    const sql = await commentSql();
    const id = `cmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    await sql.query(
      `insert into post_comment (id, post_id, user_id, parent_id, body) values ($1, $2, $3, $4, $5)`,
      [id, data.postId, context.userId, data.parentId, data.body],
    );
    return { ok: true as const, id };
  });

export const likeComment = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { commentId: string }) => ({ commentId: String(input?.commentId ?? "") }))
  .handler(async ({ data }) => {
    if (!data.commentId) return { ok: false as const };
    const sql = await commentSql();
    await sql.query(`update post_comment set likes = likes + 1 where id = $1`, [data.commentId]);
    return { ok: true as const };
  });
