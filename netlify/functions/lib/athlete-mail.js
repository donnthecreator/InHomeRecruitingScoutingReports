/* The emails athletes and parents get. Every one goes out as HTML with a plain
   text copy, and replies go to a real inbox. */
const { sendMail } = require('./portal-users');
const LOGO = 'https://inhomecollegescouts.com/inhome-logo.png';
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* big: a code to show large. button: { label, url }. */
function athleteMail({ to, subject, title, lines, big, button, foot }) {
  const text = [title, ...(big ? [big] : []), ...lines, ...(button ? [`${button.label}: ${button.url}`] : []), ...(foot ? [foot] : []), 'InHome Recruiting Intelligence'].join('\n\n');
  const p = (t, css) => `<p style="margin:0 0 16px;font:16px/1.55 Helvetica,Arial,sans-serif;color:#111111;${css || ''}">${esc(t)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0;background:#f3f3f1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f3f1"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff">
<tr><td style="background:#000000;padding:22px 28px"><img src="${LOGO}" width="168" height="70" alt="InHome Recruiting Intelligence" style="display:block;border:0;color:#ffffff;font:700 20px Helvetica,Arial,sans-serif"></td></tr>
<tr><td style="padding:30px 28px 14px">
<h1 style="margin:0 0 16px;font:700 24px/1.25 Helvetica,Arial,sans-serif;color:#111111">${esc(title)}</h1>
${big ? `<p style="margin:0 0 20px;padding:16px 0;border-top:2px solid #111111;border-bottom:2px solid #111111;font:700 36px/1.1 'Courier New',monospace;letter-spacing:6px;color:#111111">${esc(big)}</p>` : ''}
${lines.map(l => p(l)).join('\n')}
${button ? `<p style="margin:8px 0 24px"><a href="${esc(button.url)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font:700 16px Helvetica,Arial,sans-serif;padding:15px 26px">${esc(button.label)}</a></p>` : ''}
${foot ? p(foot, 'font-size:14px;color:#666666') : ''}
</td></tr>
<tr><td style="padding:16px 28px 26px;border-top:1px solid #e2e2e0;font:13px/1.5 Helvetica,Arial,sans-serif;color:#666666">InHome Recruiting Intelligence<br>Questions? Just reply to this email.</td></tr>
</table></td></tr></table></body></html>`;
  return sendMail({ to, subject, text, html, replyTo: process.env.REQUEST_EMAIL || 'drlee@inhomerecruiting.com' });
}
module.exports = { athleteMail };
