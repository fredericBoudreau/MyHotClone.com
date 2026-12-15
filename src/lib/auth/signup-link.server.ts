import { createHash, createDecipheriv, randomBytes } from "node:crypto";

function sealKey() {
  const fromEnv = process.env.BETTER_AUTH_SECRET?.trim();
  const preview = (globalThis as { __grokAuthPreviewSecret__?: string }).__grokAuthPreviewSecret__;
  const bag = globalThis as { __kupidzSeal__?: string };
  if (!fromEnv && !preview && !bag.__kupidzSeal__) bag.__kupidzSeal__ = randomBytes(32).toString("hex");
  return createHash("sha256")
    .update(fromEnv || preview || bag.__kupidzSeal__ || "")
    .digest();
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

function linkHash(token: string) {
  return createHash("sha256").update(`link:${token}`).digest("hex");
}

export async function consumeSignupLink(token: string) {
  const clean = token.trim();
  if (clean.length < 20) return { ok: false as const };
  const { getSql } = await import("../db");
  const sql = await getSql();
  const rows = await sql.query<{ email: string; name: string; password_sealed: string }>(
    `select email, name, password_sealed
     from pending_signup
     where link_token = $1 and expires_at > now()
     limit 1`,
    [linkHash(clean)],
  );
  const pending = rows[0];
  if (!pending) return { ok: false as const };
  const password = open(pending.password_sealed);
  try {
    const { auth } = await import("./server");
    await auth.api.signUpEmail({
      body: { email: pending.email, password, name: pending.name },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (!message.includes("exist")) return { ok: false as const };
  }
  await sql.query(`update "user" set "emailVerified" = true where lower("email") = lower($1)`, [pending.email]);
  await sql.query(`delete from pending_signup where email = $1`, [pending.email]);
  return { ok: true as const, email: pending.email, password };
}
