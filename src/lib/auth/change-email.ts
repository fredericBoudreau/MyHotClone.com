import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

const LOCKED = new Set(["admin@kupidz.com", "admin1@kupidz.com"]);

export const changeAccountEmail = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { email: string }) => {
    const email = String(input?.email ?? "").trim().toLowerCase();
    return { email };
  })
  .handler(async ({ data, context }) => {
    if (!data.email.includes("@") || data.email.startsWith("@") || data.email.endsWith("@")) {
      return { ok: false as const, reason: "invalid" as const };
    }
    const { getSql } = await import("../db");
    const sql = await getSql();
    const current = await sql.query<{ email: string }>(`select email from "user" where id = $1 limit 1`, [context.userId]);
    const now = current[0]?.email?.toLowerCase() ?? "";
    if (LOCKED.has(now)) return { ok: false as const, reason: "locked" as const };
    if (data.email === now) return { ok: true as const };
    if (LOCKED.has(data.email)) return { ok: false as const, reason: "taken" as const };
    const taken = await sql.query<{ id: string }>(
      `select id from "user" where lower("email") = lower($1) and id <> $2 limit 1`,
      [data.email, context.userId],
    );
    if (taken.length) return { ok: false as const, reason: "taken" as const };
    await sql.query(`update "user" set "email" = $1, "emailVerified" = true, "updatedAt" = now() where id = $2`, [
      data.email,
      context.userId,
    ]);
    return { ok: true as const };
  });
