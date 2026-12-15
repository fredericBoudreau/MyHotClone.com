const resendKey = process.env.RESEND_API_KEY?.trim() || "";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "\u0026amp;")
    .replace(/</g, "\u0026lt;")
    .replace(/>/g, "\u0026gt;")
    .replace(/"/g, "\u0026quot;")
    .replace(/'/g, "\u0026#39;");
}

function codeEmail(opts: { title: string; lead: string; note: string; code: string; confirmUrl?: string }) {
  const code = escapeHtml(opts.code);
  return `<!doctype html>
<html lang="en">
<head>
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
</head>
<body style="margin:0;padding:0;background:transparent;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:transparent;">
    <tr>
      <td align="center" style="padding:28px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;background:#141414;border-radius:28px;">
          <tr>
            <td style="padding:28px 28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="left" style="padding-bottom:16px;">
                    <img src="https://kupidz.com/logo.jpg" width="40" height="40" alt="MyHotClone" style="display:block;border:0;border-radius:10px;" />
                  </td>
                </tr>
                <tr>
                  <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:28px;line-height:1.25;font-weight:700;color:#ffffff;">
                    ${opts.title}
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#d4d4d8;">
                    ${opts.lead}
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:40px;line-height:1;font-weight:700;letter-spacing:8px;color:#ffffff;">
                    ${code}
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:18px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#a1a1aa;">
                    ${opts.note}
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
                    ${
                      opts.confirmUrl
                        ? `<a href="${escapeHtml(opts.confirmUrl)}" style="display:inline-block;background:#ffffff;color:#111111;font-size:16px;font-weight:700;line-height:1;text-decoration:none;border-radius:999px;padding:14px 32px;">Confirm</a>`
                        : `<span style="font-size:16px;line-height:1.5;color:#ffffff;">Thanks,<br />MyHotClone</span>`
                    }
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;color:#71717a;">
                    If you didn’t ask for this email, you can ignore it.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function codeText(opts: { title: string; lead: string; note: string; code: string; confirmUrl?: string }) {
  const lines = [opts.title, "", opts.lead, "", opts.code, "", opts.note];
  if (opts.confirmUrl) lines.push("", "Confirm: " + opts.confirmUrl);
  lines.push("", "If you didn’t ask for this email, you can ignore it.", "", "MyHotClone");
  return lines.join("\n");
}

async function send(to: string, subject: string, html: string, text: string) {
  const ref = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      from: "MyHotClone <help@kupidz.com>",
      reply_to: "help.kupidz@gmail.com",
      to: [to],
      subject,
      html,
      text,
      headers: {
        "X-Entity-Ref-ID": ref,
      },
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(detail || "Could not send the confirmation email.");
  }
}

export async function sendSignupCode(to: string, code: string, confirmUrl: string) {
  const mail = codeEmail({
    title: "Confirm your email",
    lead: "Enter this code in MyHotClone to finish creating your account.",
    note: "This code expires in 10 minutes.",
    code,
    confirmUrl,
  });
  await send(to, "Your MyHotClone confirmation code", mail, codeText({
    title: "Confirm your email",
    lead: "Enter this code in MyHotClone to finish creating your account.",
    note: "This code expires in 10 minutes.",
    code,
    confirmUrl,
  }));
}

export async function sendPasswordCode(to: string, code: string) {
  const mail = codeEmail({
    title: "Reset your password",
    lead: "Enter this code in MyHotClone to choose a new password.",
    note: "This code expires in 10 minutes.",
    code,
  });
  await send(to, "Your MyHotClone password code", mail, codeText({
    title: "Reset your password",
    lead: "Enter this code in MyHotClone to choose a new password.",
    note: "This code expires in 10 minutes.",
    code,
  }));
}
