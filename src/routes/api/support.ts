import { createFileRoute } from "@tanstack/react-router";
import { sendSupportRequest } from "@/lib/support-mail.server";

export const Route = createFileRoute("/api/support")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Send a name, email, and message." }, { status: 400 });
        }
        const name = field(body, "name");
        const email = field(body, "email");
        const message = field(body, "message");
        if (name.length < 2 || name.length > 80) {
          return Response.json({ error: "Enter your name." }, { status: 400 });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
          return Response.json({ error: "Enter a valid email." }, { status: 400 });
        }
        if (message.length < 2 || message.length > 4000) {
          return Response.json({ error: "Write a short message." }, { status: 400 });
        }

        const result = await sendSupportRequest({ name, email, message });
        if (!result.ok) return Response.json({ error: result.error }, { status: 502 });
        return Response.json({ ok: true });
      },
    },
  },
});

function field(body: unknown, key: string) {
  if (!body || typeof body !== "object") return "";
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" ? value.trim() : "";
}
