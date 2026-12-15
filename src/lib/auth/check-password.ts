import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

export const checkCurrentPassword = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { password: string }) => ({ password: String(input?.password ?? "") }))
  .handler(async ({ data, context }) => {
    if (!data.password) return { ok: false as const };
    const { getSql } = await import("../db");
    const sql = await getSql();
    const rows = await sql.query<{ password: string | null }>(
      `select password from "account" where "userId" = $1 and password is not null limit 1`,
      [context.userId],
    );
    const hash = rows[0]?.password;
    if (!hash) return { ok: false as const };
    const { verifyPassword } = await import("better-auth/crypto");
    const ok = await verifyPassword({ hash, password: data.password });
    return { ok };
  });
