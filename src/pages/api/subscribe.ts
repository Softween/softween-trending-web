import type { APIRoute } from 'astro';
import { addSubscriber } from '../../lib/db';
import { networkOf, take } from '../../lib/limits';

const HOUR = 3600;
const DAY = 86400;
/** Requests from one network in an hour. */
const PER_NETWORK = 5;
/** Requests from everyone in a UTC day. Our Gmail account stops for a day at 2,000 mails, digests included. */
const PER_DAY = 100;
/** Confirmation mails to one address in a day: the first, and one more for a lost one. */
const PER_ADDRESS = 2;

const refuse = (error: string, retryAfter: number) =>
  new Response(JSON.stringify({ error }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfter) },
  });

export const POST: APIRoute = async ({ request, locals }) => {
  const env = (locals as { runtime: { env: { DB: D1Database; MAILER_CONFIRM_URL?: string; CONFIRM_SECRET?: string } } }).runtime.env;
  const db = env.DB;

  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!(await take(db, `rl:sub:${networkOf(request)}`, PER_NETWORK, HOUR))) {
    return refuse('Çok fazla istek gönderdiniz. Lütfen daha sonra tekrar deneyin.', HOUR);
  }

  const contentType = request.headers.get('content-type') ?? '';
  let email = '';

  if (contentType.includes('application/json')) {
    const body = await request.json();
    email = (body as { email?: string }).email ?? '';
  } else {
    const formData = await request.formData();
    email = formData.get('email')?.toString() ?? '';
  }

  email = email.trim().toLowerCase();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || email.length > 254 || !emailRegex.test(email)) {
    return new Response(JSON.stringify({ error: 'Geçerli bir email adresi girin.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Counted before the address is looked up, so a full day answers every address the same.
  if (!(await take(db, 'rl:sub:total', PER_DAY, DAY))) {
    console.error(`[alert] subscribe: today's ${PER_DAY} requests are used up`);
    return refuse('Bugün çok fazla abonelik isteği aldık. Lütfen yarın tekrar deneyin.', DAY);
  }

  const result = await addSubscriber(db, email, ip);

  if (result.status === 'error') {
    return new Response(JSON.stringify({ error: 'Abonelik kaydedilemedi, lütfen tekrar deneyin.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  // 'already' returns the SAME generic response as 'confirm' below, so the
  // endpoint never reveals whether an address is already a confirmed subscriber
  // (no email enumeration). Only 'confirm' actually triggers a send.
  // status === 'confirm' -> ask the mailer to send the confirmation email
  if (env.MAILER_CONFIRM_URL && env.CONFIRM_SECRET && result.confirmToken && (await take(db, `rl:sub:to:${email}`, PER_ADDRESS, DAY))) {
    try {
      await fetch(`${env.MAILER_CONFIRM_URL}/send-confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.CONFIRM_SECRET}` },
        body: JSON.stringify({ email, confirmToken: result.confirmToken }),
      });
    } catch {
      // Confirmation email is best-effort; token is stored so it can be re-sent.
    }
  }

  return new Response(JSON.stringify({ success: true, message: 'Onay maili gönderdik, lütfen e-posta kutunu kontrol et.' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
