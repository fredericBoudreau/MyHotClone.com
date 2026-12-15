import { createFileRoute } from "@tanstack/react-router";

function page(title: string, body: string, redirect: boolean) {
  const headers = new Headers({ "content-type": "text/html; charset=utf-8" });
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:#111;color:#fff;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;">
  <p style="padding:48px 24px;font-size:18px;">${body}</p>
  ${redirect ? `<script>try{sessionStorage.setItem("kupidz-open-account","1")}catch(e){}location.replace("/")</script>` : `<p style="padding:0 24px;"><a href="/" style="color:#fff;">Back to MyHotClone</a></p>`}
</body>
</html>`;
  return { headers, html };
}

export const Route = createFileRoute("/confirm")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const token = new URL(request.url).searchParams.get("token") ?? "";
        const safe = token.replace(/[^a-f0-9]/gi, "").slice(0, 80);
        const headers = new Headers({ "content-type": "text/html; charset=utf-8" });
        const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirm</title></head>
<body style="margin:0;background:#111;color:#fff;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;">
  <p style="padding:48px 24px;font-size:18px;">Confirming your email…</p>
  <form id="f" method="POST" action="/confirm"><input type="hidden" name="token" value="${safe}"></form>
  <script>document.getElementById("f").submit()</script>
</body>
</html>`;
        return new Response(html, { headers });
      },
      POST: async ({ request }) => {
        const form = await request.formData();
        const token = String(form.get("token") ?? "");
        const { consumeSignupLink } = await import("@/lib/auth/signup-link.server");
        const consumed = await consumeSignupLink(token);
        if (!consumed.ok) {
          const fail = page("Link expired", "This confirmation link is expired or already used.", false);
          return new Response(fail.html, { status: 400, headers: fail.headers });
        }
        const { auth } = await import("@/lib/auth/server");
        const signedIn = await auth.api.signInEmail({
          body: { email: consumed.email, password: consumed.password },
          asResponse: true,
        });
        const ok = page("Email confirmed", "Your email is confirmed. Opening MyHotClone…", true);
        for (const cookie of signedIn.headers.getSetCookie()) ok.headers.append("Set-Cookie", cookie);
        return new Response(ok.html, { headers: ok.headers });
      },
    },
  },
});
