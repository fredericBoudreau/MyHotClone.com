import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

export const getAccountCreatedAt = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    try {
      const { getSql } = await import("../db");
      const sql = await getSql();
      const rows = await sql.query<Record<string, unknown>>(
        `select * from "user" where id = $1 limit 1`,
        [context.userId],
      );
      const row = rows[0];
      if (!row) return null;
      const date = row.createdAt ?? row.created_at ?? row.createdat ?? row.joinedAt ?? row.joined_at;
      return date ? String(date) : null;
      return date ? String(date) : null;
    } catch {
      return null;
    }
  });
