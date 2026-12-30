/* =====================================================================
   athlete-chat.js
   Game plan assistant on inhomerecruiting.com/athlete.
   POST { code, plan, messages:[{role,content}] } -> { reply }
   Only a live athlete or parent code can use it. Message text is not
   stored; only a per-account daily count.
   ENV: DATABASE_URL, ANTHROPIC_API_KEY, ANTHROPIC_MODEL (optional)
===================================================================== */
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');
const sql = neon(process.env.DATABASE_URL);

const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' };
const ok = (b) => ({ statusCode: 200, headers: HEADERS, body: JSON.stringify(b) });
const fail = (c, m) => ({ statusCode: c, headers: HEADERS, body: JSON.stringify({ error: m }) });
const norm = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const DAILY_LIMIT = 40;

const SYSTEM = `You are the InHome game plan assistant. You are software, not a person, and you say so if asked.
You answer a high school athlete or his parent about the recruiting game plan given below.
Rules:
- Answer from the plan. If the plan does not cover it, say so and tell them to ask their InHome contact.
- Never promise an offer, a star rating, interest from a school, or a result.
- The athlete is a minor. Do not give supplement, drug, calorie or dosing advice, and do not change the training or nutrition plan. For pain or injury, send them to the athletic trainer or a doctor.
- Eligibility, contracts, agents, NIL and association rules: tell them to confirm with the school counselor, the NCAA Eligibility Center, GHSA or a lawyer.
- If someone sounds unsafe or in crisis, tell them to talk to a trusted adult now and to call or text 988.
- Keep answers short and plain. No em dashes. No markdown.`;

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: HEADERS, body: '' };
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed');
  let b; try { b = JSON.parse(event.body || '{}'); } catch { return fail(400, 'Bad request'); }
  try {
    if (norm(b.code).length < 12) return fail(401, 'Sign in again');
    const hash = crypto.createHash('sha256').update(norm(b.code)).digest('hex');
    const [acct] = await sql`SELECT id, role FROM athlete_accounts WHERE code_hash = ${hash} AND revoked_at IS NULL`;
    if (!acct) return fail(401, 'Chat is not set up for this account yet');

    let messages = (Array.isArray(b.messages) ? b.messages : []).slice(-10)
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
    while (messages.length && messages[0].role !== 'user') messages.shift();
    if (!messages.length || messages[messages.length - 1].role !== 'user') return fail(400, 'Ask a question');

    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return fail(503, 'Chat is not configured yet');

    await sql`CREATE TABLE IF NOT EXISTS athlete_chat_use (
      account_id INTEGER NOT NULL, day DATE NOT NULL DEFAULT current_date, n INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (account_id, day))`;
    const [use] = await sql`INSERT INTO athlete_chat_use (account_id, n) VALUES (${acct.id}, 1)
      ON CONFLICT (account_id, day) DO UPDATE SET n = athlete_chat_use.n + 1 RETURNING n`;
    if (use.n > DAILY_LIMIT) return fail(429, 'That is the limit for today. Try again tomorrow.');

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6', max_tokens: 500,
        system: `${SYSTEM}\n\nYou are talking with the ${acct.role}.\n\nGAME PLAN:\n${String(b.plan || '').slice(0, 30000)}`,
        messages })
    });
    const data = await res.json();
    if (!res.ok) { console.error('athlete-chat api:', res.status, data && data.error && data.error.message); return fail(502, 'Chat is down. Try again shortly.'); }
    const reply = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
    return reply ? ok({ reply }) : fail(502, 'No answer came back. Try again.');
  } catch (err) {
    console.error('athlete-chat error:', err);
    return fail(500, 'Something went wrong');
  }
};
