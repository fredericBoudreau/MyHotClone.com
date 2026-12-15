import { createHash, createCipheriv, createDecipheriv, randomBytes, randomInt } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";

function sealKey() {
  const fromEnv = process.env.BETTER_AUTH_SECRET?.trim();
  const preview = (globalThis as { __grokAuthPreviewSecret__?: string }).__grokAuthPreviewSecret__;
  const bag = globalThis as { __kupidzSeal__?: string };
  if (!fromEnv && !preview && !bag.__kupidzSeal__) bag.__kupidzSeal__ = randomBytes(32).toString("hex");
  return createHash("sha256")
    .update(fromEnv || preview || bag.__kupidzSeal__ || "")
    .digest();
}

function seal(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

function open(payload: string) {
  const buf = Buffer.from(payload, "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const enc = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", sealKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

function codeHash(email: string, code: string) {
  return createHash("sha256").update(`${email}:${code}`).digest("hex");
}

export const startSignup = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; name: string; password: string; origin?: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase(),
    name: String(input?.name ?? "").trim(),
    password: String(input?.password ?? ""),
    origin: String(input?.origin ?? ""),
  }))
  .handler(async ({ data }) => {
    if (!data.email.includes("@") || data.password.length < 8 || data.name.trim().length < 3) {
      return { ok: false as const, reason: "invalid" as const };
    }
    const { getSql } = await import("../db");
    const sql = await getSql();
    const emailRows = await sql.query<{ id: string }>(
      `select id from "user" where lower("email") = lower($1) limit 1`,
      [data.email],
    );
    if (emailRows.length) return { ok: false as const, reason: "email" as const };
    const nameRows = await sql.query<{ id: string }>(
      `select id from "user" where lower("name") = lower($1) limit 1`,
      [data.name],
    );
    if (nameRows.length) return { ok: false as const, reason: "username" as const };
    const code = String(randomInt(100000, 1000000));
    const linkToken = randomBytes(32).toString("hex");
    const sealed = seal(data.password);
    const hashed = codeHash(data.email, code);
    try {
      await sql.query(
        `insert into pending_signup (email, name, password_sealed, code_hash, link_token, expires_at)
         values ($1, $2, $3, $4, $5, now() + interval '10 minutes')
         on conflict (email) do update
           set name = excluded.name,
               password_sealed = excluded.password_sealed,
               code_hash = excluded.code_hash,
               link_token = excluded.link_token,
               expires_at = excluded.expires_at`,
        [data.email, data.name, sealed, hashed, codeHash("link", linkToken)],
      );
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (!message.includes("link_token")) throw error;
      await sql.query(
        `insert into pending_signup (email, name, password_sealed, code_hash, expires_at)
         values ($1, $2, $3, $4, now() + interval '10 minutes')
         on conflict (email) do update
           set name = excluded.name,
               password_sealed = excluded.password_sealed,
               code_hash = excluded.code_hash,
               expires_at = excluded.expires_at`,
        [data.email, data.name, sealed, hashed],
      );
    }
    const origin = safeOrigin(data.origin);
    try {
      const { sendSignupCode } = await import("./send-verification.server");
      await sendSignupCode(data.email, code, `${origin}/confirm?token=${linkToken}`);
    } catch (error) {
      await sql.query(`delete from pending_signup where email = $1`, [data.email]);
      console.error("[signup] could not send the code", error);
      return { ok: false as const, reason: "send" as const };
    }
    return { ok: true as const };
  });

function safeOrigin(raw: string) {
  try {
    const url = new URL(raw);
    const host = url.hostname;
    const ok =
      host === "kupidz.com" ||
      host === "www.kupidz.com" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".grok-sandbox.com");
    if (ok && (url.protocol === "https:" || host === "localhost" || host === "127.0.0.1")) return url.origin;
  } catch {
    /* fall through */
  }
  return "https://kupidz.com";
}

export const confirmSignup = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; code: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase(),
    code: String(input?.code ?? "").replace(/\D/g, ""),
  }))
  .handler(async ({ data }) => {
    const { getSql } = await import("../db");
    const sql = await getSql();
    const rows = await sql.query<{ name: string; password_sealed: string; code_hash: string }>(
      `select name, password_sealed, code_hash
       from pending_signup
       where email = $1 and expires_at > now()
       limit 1`,
      [data.email],
    );
    const pending = rows[0];
    if (!pending || pending.code_hash !== codeHash(data.email, data.code)) {
      return { ok: false as const, reason: "code" as const };
    }
    const password = open(pending.password_sealed);
    try {
      const { auth } = await import("./server");
      await auth.api.signUpEmail({
        body: { email: data.email, password, name: pending.name },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("username")) return { ok: false as const, reason: "username" as const };
      return { ok: false as const, reason: "email" as const };
    }
    await sql.query(`update "user" set "emailVerified" = true where lower("email") = lower($1)`, [data.email]);
    await sql.query(`delete from pending_signup where email = $1`, [data.email]);
    return { ok: true as const };
  });
