import { createHash, randomBytes, randomInt } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";

async function readySql() {
  const { getSql } = await import("../db");
  const sql = await getSql();
  await sql.query(
    `create table if not exists pending_reset (
      email text primary key,
      code_hash text not null,
      reset_token_hash text,
      expires_at timestamptz not null
    )`,
  );
  return sql;
}

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export const requestPasswordCode = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase(),
  }))
  .handler(async ({ data }) => {
    if (!data.email.includes("@")) return { ok: false as const, reason: "missing" as const };
    const sql = await readySql();
    const users = await sql.query<{ id: string }>(
      `select id from "user" where lower("email") = lower($1) limit 1`,
      [data.email],
    );
    if (!users.length) return { ok: false as const, reason: "missing" as const };
    const accounts = await sql.query<{ id: string }>(
      `select id from "account" where "userId" = $1 and "providerId" = 'credential' limit 1`,
      [users[0].id],
    );
    if (!accounts.length) return { ok: false as const, reason: "missing" as const };
    const code = String(randomInt(100000, 1000000));
    await sql.query(
      `insert into pending_reset (email, code_hash, reset_token_hash, expires_at)
       values ($1, $2, null, now() + interval '10 minutes')
       on conflict (email) do update
         set code_hash = excluded.code_hash,
             reset_token_hash = null,
             expires_at = excluded.expires_at`,
      [data.email, digest(`${data.email}:${code}`)],
    );
    try {
      const { sendPasswordCode } = await import("./send-verification.server");
      await sendPasswordCode(data.email, code);
    } catch {
      await sql.query(`delete from pending_reset where email = $1`, [data.email]);
      return { ok: false as const, reason: "send" as const };
    }
    return { ok: true as const };
  });

export const confirmPasswordCode = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; code: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase(),
    code: String(input?.code ?? "").replace(/\D/g, ""),
  }))
  .handler(async ({ data }) => {
    const sql = await readySql();
    const rows = await sql.query<{ code_hash: string }>(
      `select code_hash from pending_reset where email = $1 and expires_at > now() limit 1`,
      [data.email],
    );
    const pending = rows[0];
    if (!pending || pending.code_hash !== digest(`${data.email}:${data.code}`)) {
      return { ok: false as const, reason: "code" as const };
    }
    const token = randomBytes(32).toString("hex");
    await sql.query(
      `update pending_reset set reset_token_hash = $2, expires_at = now() + interval '10 minutes' where email = $1`,
      [data.email, digest(token)],
    );
    return { ok: true as const, token };
  });

export const saveNewPassword = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; token: string; password: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase(),
    token: String(input?.token ?? ""),
    password: String(input?.password ?? ""),
  }))
  .handler(async ({ data }) => {
    if (data.password.length < 8 || !data.token) return { ok: false as const, reason: "invalid" as const };
    const sql = await readySql();
    const rows = await sql.query<{ reset_token_hash: string | null }>(
      `select reset_token_hash from pending_reset where email = $1 and expires_at > now() limit 1`,
      [data.email],
    );
    const pending = rows[0];
    if (!pending?.reset_token_hash || pending.reset_token_hash !== digest(data.token)) {
      return { ok: false as const, reason: "code" as const };
    }
    const users = await sql.query<{ id: string }>(
      `select id from "user" where lower("email") = lower($1) limit 1`,
      [data.email],
    );
    if (!users.length) return { ok: false as const, reason: "missing" as const };
    const { auth } = await import("./server");
    const ctx = await auth.$context;
    const hash = await ctx.password.hash(data.password);
    await ctx.internalAdapter.updatePassword(users[0].id, hash);
    await sql.query(`delete from "session" where "userId" = $1`, [users[0].id]);
    await sql.query(`delete from pending_reset where email = $1`, [data.email]);
    return { ok: true as const };
  });
