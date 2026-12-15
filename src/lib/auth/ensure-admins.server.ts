import { getSql } from "../db";
import { ADMIN_LOGINS } from "./admins";

const ADMINS = [
  { ...ADMIN_LOGINS[0], password: "admin", username: "admin", displayName: "Admin" },
  { ...ADMIN_LOGINS[1], password: "admin1", username: "admin1", displayName: "Admin 1" },
] as const;

type AuthLike = {
  $context: Promise<{
    password: { hash: (password: string) => Promise<string> };
    internalAdapter: {
      createUser: (user: Record<string, unknown>) => Promise<{ id: string } | null>;
      linkAccount: (account: Record<string, unknown>) => Promise<unknown>;
      updatePassword: (userId: string, hash: string) => Promise<unknown>;
    };
  }>;
};

export async function ensureAdmins(auth: AuthLike) {
  const sql = await getSql();
  await sql.query(`alter table "user" add column if not exists "creator" boolean not null default false`);
  await sql.query(`alter table "user" add column if not exists "displayName" text`);
  await sql.query(`alter table "user" add column if not exists "theme" text`);
  await sql.query(`alter table "user" add column if not exists "lang" text`);
  const ctx = await auth.$context;
  for (const admin of ADMINS) {
    const existing = await sql.query<{ id: string }>(
      `select id from "user" where lower("email") = lower($1) limit 1`,
      [admin.email],
    );
    let userId = existing[0]?.id;
    if (!userId) {
      const created = await ctx.internalAdapter.createUser({
        email: admin.email,
        name: admin.username,
        displayName: admin.displayName,
        emailVerified: true,
      });
      if (!created) continue;
      userId = created.id;
      const hash = await ctx.password.hash(admin.password);
      await ctx.internalAdapter.linkAccount({
        userId,
        providerId: "credential",
        accountId: userId,
        password: hash,
      });
    }
    await sql.query(
      `update "user" set "emailVerified" = true, "name" = $2, "displayName" = $3 where id = $1`,
      [userId, admin.username, admin.displayName],
    );
    const hash = await ctx.password.hash(admin.password);
    await ctx.internalAdapter.updatePassword(userId, hash);
  }
}
