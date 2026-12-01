import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { escapeHtml } from './http.js';

let transporter = null;
if (!env.brevoApiKey && env.smtp.host && env.smtp.user) {
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
    // Fail fast instead of hanging ~2 minutes when the host blocks SMTP.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

// "JIVE <shop@example.com>" -> { name: 'JIVE', email: 'shop@example.com' }
function parseFrom(from) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from || '');
  return m ? { name: m[1] || 'JIVE', email: m[2] } : { name: 'JIVE', email: (from || '').trim() };
}

async function sendViaBrevo({ to, subject, html, attachments = [] }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.brevoApiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: parseFrom(env.smtp.from), to: [{ email: to }], subject, htmlContent: html, ...(attachments.length ? { attachment: attachments.map((a) => ({ name: a.filename, content: a.content.toString('base64') })) } : {}) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

const shell = (title, body) => `
<div style="background:#f5f4f0;padding:32px 0;font-family:Helvetica,Arial,sans-serif;color:#0a0a0a">
  <div style="max-width:520px;margin:0 auto;background:#fff;padding:40px">
    <div style="font-size:28px;font-weight:900;letter-spacing:6px">JIVE</div>
    <h1 style="font-size:18px;text-transform:uppercase;letter-spacing:2px;margin:32px 0 16px">${escapeHtml(title)}</h1>
    ${body}
    <p style="font-size:12px;color:#777;margin-top:40px">JIVE — Premium Streetwear</p>
  </div>
</div>`;

/** attachments: [{ filename, content: Buffer }] */
export async function sendMail({ to, subject, title, html, attachments = [] }) {
  if (!env.brevoApiKey && !transporter) {
    // Development fallback: no email provider configured.
    console.log(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}${attachments.length ? `\n[mail:dev] Attachments: ${attachments.map((a) => `${a.filename} (${a.content.length} bytes)`).join(', ')}` : ''}\n[mail:dev] ${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}\n`);
    return;
  }
  const body = shell(title || subject, html);
  try {
    if (env.brevoApiKey) await sendViaBrevo({ to, subject, html: body, attachments });
    else await transporter.sendMail({ from: env.smtp.from, to, subject, html: body, attachments });
  } catch (err) {
    console.error('[mail] send failed:', err.message);
  }
}

export const sendOtpMail = (to, otp, purpose) =>
  sendMail({
    to,
    subject: purpose === 'reset' ? 'Reset your JIVE password' : 'Verify your JIVE account',
    title: purpose === 'reset' ? 'Password reset code' : 'Verification code',
    html: `<p>Your one-time code is</p><p style="font-size:32px;font-weight:700;letter-spacing:8px">${otp}</p><p>It expires in 10 minutes. If you did not request this, ignore this email.</p>`,
  });

export const sendOrderMail = (to, order, heading = 'Order confirmed', message = '', attachments = []) =>
  sendMail({
    to,
    attachments,
    subject: `JIVE order ${order.orderNumber} — ${heading}`,
    title: heading,
    html: `<p>Order <strong>${escapeHtml(order.orderNumber)}</strong></p>${message ? `<p>${escapeHtml(message)}</p>` : ''}
      <table style="width:100%;border-collapse:collapse;font-size:14px">${order.items
        .map((i) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${escapeHtml(i.name)} — ${escapeHtml(i.size)} / ${escapeHtml(i.color)} × ${i.qty}</td><td style="text-align:right;border-bottom:1px solid #eee">₹${(i.price * i.qty).toFixed(2)}</td></tr>`)
        .join('')}</table>
      <p style="font-size:16px"><strong>Total: ₹${order.total.toFixed(2)}</strong> (${order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Paid online'})</p>
      ${order.tracking?.number ? `<p>Tracking: ${escapeHtml(order.tracking.carrier || '')} ${escapeHtml(order.tracking.number)}</p>` : ''}`,
  });
