import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";

async function endSession(request: Request) {
  const signedOut = await auth.api.signOut({
    headers: request.headers,
    asResponse: true,
  });
  const headers = new Headers();
  for (const cookie of signedOut.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
  headers.set("Location", "/");
  return new Response(null, { status: 303, headers });
}

export const Route = createFileRoute("/logout")({
  server: {
    handlers: {
      POST: ({ request }) => endSession(request),
      GET: ({ request }) => endSession(request),
    },
  },
});
