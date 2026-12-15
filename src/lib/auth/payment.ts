import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

export type SavedCard = {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  holder: string;
};

export const getPaymentMethod = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<SavedCard | null> => {
    const { getSql } = await import("../db");
    const sql = await getSql();
    const rows = await sql.query<{ brand: string; last4: string; exp_month: number; exp_year: number; holder: string }>(
      `select brand, last4, exp_month, exp_year, holder from payment_method where user_id = $1 limit 1`,
      [context.userId],
    );
    const row = rows[0];
    if (!row) return null;
    return { brand: row.brand, last4: row.last4, expMonth: row.exp_month, expYear: row.exp_year, holder: row.holder };
  });

export const savePaymentMethod = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator((input: SavedCard) => {
    const last4 = String(input?.last4 ?? "").replace(/\D/g, "");
    const expMonth = Number(input?.expMonth);
    const expYear = Number(input?.expYear);
    const holder = String(input?.holder ?? "").trim().slice(0, 80);
    const brand = String(input?.brand ?? "Card").slice(0, 20);
    return { last4, expMonth, expYear, holder, brand };
  })
  .handler(async ({ data, context }) => {
    if (!/^\d{4}$/.test(data.last4) || data.holder.length < 2) return { ok: false as const };
    if (data.expMonth < 1 || data.expMonth > 12) return { ok: false as const };
    const now = new Date();
    const expired = data.expYear < now.getFullYear() || (data.expYear === now.getFullYear() && data.expMonth < now.getMonth() + 1);
    if (expired || data.expYear > now.getFullYear() + 20) return { ok: false as const };
    const { getSql } = await import("../db");
    const sql = await getSql();
    await sql.query(
      `insert into payment_method (user_id, brand, last4, exp_month, exp_year, holder)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id) do update
         set brand = excluded.brand, last4 = excluded.last4, exp_month = excluded.exp_month, exp_year = excluded.exp_year, holder = excluded.holder`,
      [context.userId, data.brand, data.last4, data.expMonth, data.expYear, data.holder],
    );
    return { ok: true as const };
  });
