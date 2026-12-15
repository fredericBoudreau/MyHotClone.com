import { createServerFn } from "@tanstack/react-start";

export type PersonHit = {
  id: string;
  username: string;
  displayName: string;
  image: string | null;
};

export const searchPeople = createServerFn({ method: "GET" })
  .inputValidator((input: { q: string }) => ({
    q: String(input?.q ?? "").trim().slice(0, 40),
  }))
  .handler(async ({ data }): Promise<PersonHit[]> => {
    const q = data.q.replace(/[%_\\]/g, "");
    if (q.length < 1) return [];
    const { getSql } = await import("./db");
    const sql = await getSql();
    const rows = await sql.query<{ id: string; name: string; displayName: string | null; image: string | null }>(
      `select id, name, "displayName", image from "user"
       where lower(name) like lower($1) or lower(coalesce("displayName", '')) like lower($1)
       order by name
       limit 20`,
      [`%${q}%`],
    );
    return rows.map((row) => ({
      id: row.id,
      username: row.name,
      displayName: row.displayName || row.name,
      image: row.image,
    }));
  });
