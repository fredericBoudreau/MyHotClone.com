import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env.XAI_API_KEY;
        if (!key) return Response.json({ error: "No API key" }, { status: 500 });
        const body = await request.json().catch(() => null);
        const text = body && typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
        if (!text) return Response.json({ error: "No text" }, { status: 400 });
        const res = await fetch("https://api.x.ai/v1/tts", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text,
            voice_id: "ara",
            language: "en",
            speed: 1,
          }),
        });
        if (!res.ok) return Response.json({ error: "Voice failed" }, { status: 502 });
        const audio = await res.arrayBuffer();
        return new Response(audio, {
          headers: {
            "Content-Type": res.headers.get("content-type") || "audio/mpeg",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
