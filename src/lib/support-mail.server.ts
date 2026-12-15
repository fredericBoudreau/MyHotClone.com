const TO = "help.kupidz@gmail.com";

export async function sendSupportRequest(input: { name: string; email: string; message: string }) {
  const body = new FormData();
  body.set("name", input.name);
  body.set("email", input.email);
  body.set("message", input.message);
  body.set("_replyto", input.email);
  body.set("_subject", "MyHotClone support request");
  body.set("_template", "table");
  body.set("_captcha", "false");
  const sent = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(TO)}`, {
    method: "POST",
    headers: { Accept: "application/json" },
    body,
  });
  const data = (await sent.json().catch(() => null)) as { success?: string | boolean; message?: string } | null;
  if (!sent.ok || data?.success === "false" || data?.success === false) {
    const raw = data?.message || "";
    const error = /rate limit/i.test(raw)
      ? "Support is busy right now. Try again in a few minutes."
      : raw || "Could not send that request.";
    return { ok: false as const, error };
  }
  return { ok: true as const };
}
