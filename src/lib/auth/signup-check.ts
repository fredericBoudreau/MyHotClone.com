import { createServerFn } from "@tanstack/react-start";

export const checkSignupTaken = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; name: string }) => ({
    email: String(input?.email ?? "").trim().toLowerCase(),
    name: String(input?.name ?? "").trim(),
  }))
  .handler(async ({ data }) => {
    const { getSql } = await import("../db");
    const sql = await getSql();
    const emailRows = data.email
      ? await sql.query<{ id: string }>(
          `select id from "user" where lower("email") = lower($1) limit 1`,
          [data.email],
        )
      : [];
    const nameRows = data.name
      ? await sql.query<{ id: string }>(
          `select id from "user" where lower("name") = lower($1) limit 1`,
          [data.name],
        )
      : [];
    return {
      emailTaken: emailRows.length > 0,
      usernameTaken: nameRows.length > 0,
    };
  });
