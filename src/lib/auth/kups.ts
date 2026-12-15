import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

const PACKS = [
  { id: "100", kups: 100, price: 10, bonus: null },
  { id: "500", kups: 550, price: 45, bonus: "10% EXTRA" },
  { id: "1200", kups: 1400, price: 100, bonus: "17% EXTRA" },
  { id: "3000", kups: 4000, price: 250, bonus: "33% EXTRA" },
];

async function kupsSql() {
  const { getSql } = await import("../db");
  const sql = await getSql();
  await sql.query(
    `create table if not exists kups_balance (
      user_id text primary key references "user"(id) on delete cascade,
      balance integer not null default 0
    )`,
  );
  await sql.query(
    `create table if not exists kups_log (
      id text primary key,
      user_id text not null references "user"(id) on delete cascade,
      amount integer not null,
      reason text not null,
      created_at timestamptz not null default now()
    )`,
  );
  return sql;
}

export const getBalance = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await kupsSql();
    const rows = await sql.query<{ balance: number }>(`select balance from kups_balance where user_id = $1`, [context.userId]);
    return { balance: rows[0]?.balance ?? 0 };
  });

export const getPacks = createServerFn({ method: "GET" }).handler(async () => PACKS);

export const buyPack = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { packId: string }) => ({ packId: String(input?.packId ?? "") }))
  .handler(async ({ data, context }) => {
    const pack = PACKS.find((p) => p.id === data.packId);
    if (!pack) return { ok: false as const };
    const sql = await kupsSql();
    await sql.query(
      `insert into kups_balance (user_id, balance) values ($1, $2)
       on conflict (user_id) do update set balance = kups_balance.balance + $2`,
      [context.userId, pack.kups],
    );
    const id = `kups-${Date.now().toString(36)}`;
    await sql.query(`insert into kups_log (id, user_id, amount, reason) values ($1, $2, $3, $4)`, [id, context.userId, pack.kups, `bought ${pack.id}`]);
    return { ok: true as const, kups: pack.kups };
  });

export const spendKups = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: { amount: number; reason: string }) => ({
    amount: Math.max(0, Math.floor(Number(input?.amount ?? 0))),
    reason: String(input?.reason ?? "").slice(0, 100),
  }))
  .handler(async ({ data, context }) => {
    if (data.amount < 1) return { ok: false as const };
    const sql = await kupsSql();
    const rows = await sql.query<{ balance: number }>(`select balance from kups_balance where user_id = $1`, [context.userId]);
    const balance = rows[0]?.balance ?? 0;
    if (balance < data.amount) return { ok: false as const, balance };
    await sql.query(`update kups_balance set balance = balance - $1 where user_id = $2`, [data.amount, context.userId]);
    const id = `kups-${Date.now().toString(36)}`;
    await sql.query(`insert into kups_log (id, user_id, amount, reason) values ($1, $2, $3, $4)`, [id, context.userId, -data.amount, data.reason]);
    return { ok: true as const, balance: balance - data.amount };
  });
