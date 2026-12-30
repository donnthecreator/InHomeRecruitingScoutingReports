/* =====================================================================
   athlete-account.js
   One login per person, tied to one prospect record. Athletes and
   parents get different codes. Only a hash of each code is stored.

   Athlete/parent (from inhomerecruiting.com/athlete):
     POST { code }  -> profile, photo, offers, film and assessment status.
                       Only the athlete gets his upload and test links.
     Scouting reports and grades are never returned.

   Admin (athlete-accounts.html, admin token):
     POST { action:"search", q }
     POST { action:"addPlayer", name, school, position, classYear }
     POST { action:"photo", prospectId, dataBase64, contentType }
     POST { action:"create", prospectId, role, code? }  -> code shown once
     POST { action:"list" }
     POST { action:"revoke", id }

   ENV: DATABASE_URL, ADMIN_SECRET
===================================================================== */
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');
const { frameStore } = require('./lib/blobs');
const sql = neon(process.env.DATABASE_URL);

const APP = 'https://inhomerecruitingapp.netlify.app';
const SCOUT = 'https://inhomecollegescouts.com';
const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Cache-Control': 'no-store' };
const ok = (b) => ({ statusCode: 200, headers: HEADERS, body: JSON.stringify(b) });
const fail = (c, m) => ({ statusCode: c, headers: HEADERS, body: JSON.stringify({ error: m }) });
const s = (v, n) => (v === null || v === undefined) ? null : (String(v).trim().slice(0, n) || null);
const norm = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hash = (v) => crypto.createHash('sha256').update(norm(v)).digest('hex');
const token = () => crypto.randomBytes(16).toString('base64url');

function isAdmin(event) {
  const secret = process.env.ADMIN_SECRET; if (!secret) return false;
  const h = event.headers || {};
  const [exp, sig] = String(h.authorization || h.Authorization || '').replace(/^Bearer\s+/i, '').trim().split('.');
  if (!exp || !sig || !Number(exp) || Date.now() > Number(exp)) return false;
  const a = Buffer.from(sig), b = Buffer.from(crypto.createHmac('sha256', secret).update(exp).digest('hex'));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function ensure() {
  await sql`CREATE TABLE IF NOT EXISTS athlete_accounts (
    id SERIAL PRIMARY KEY, code_hash TEXT UNIQUE NOT NULL, prospect_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'athlete', created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ)`;
  await sql`CREATE TABLE IF NOT EXISTS film_invites (
    id SERIAL PRIMARY KEY, token TEXT UNIQUE NOT NULL, prospect_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'sent', sent_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), opened_at TIMESTAMPTZ, completed_at TIMESTAMPTZ)`;
  await sql`CREATE TABLE IF NOT EXISTS assessments (
    id SERIAL PRIMARY KEY, token TEXT UNIQUE NOT NULL, prospect_id INTEGER REFERENCES prospects(id) ON DELETE CASCADE,
    athlete_name TEXT, school TEXT, position TEXT, kind TEXT NOT NULL DEFAULT 'interview', status TEXT NOT NULL DEFAULT 'sent',
    answers JSONB NOT NULL DEFAULT '{}'::jsonb, score_pct NUMERIC, score_detail JSONB, sent_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), started_at TIMESTAMPTZ, completed_at TIMESTAMPTZ)`;
  await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS hudl_link TEXT`;
}

async function login(code) {
  if (norm(code).length < 12) return fail(404, 'No account for that code');
  const [acct] = await sql`SELECT * FROM athlete_accounts WHERE code_hash = ${hash(code)} AND revoked_at IS NULL`;
  if (!acct) return fail(404, 'No account for that code');
  const [p] = await sql`SELECT * FROM prospects WHERE id = ${acct.prospect_id}`;
  if (!p) return fail(404, 'Player not found');
  await sql`UPDATE athlete_accounts SET last_login_at = now() WHERE id = ${acct.id}`;
  let offers = [];
  try { offers = await sql`SELECT COALESCE(pg.short_name, o.school_other, o.school_key) AS school FROM prospect_offers o LEFT JOIN programs pg ON pg.school_key = o.school_key WHERE o.prospect_id = ${p.id}`; } catch (e) {}
  let claims = [];
  try { claims = await sql`SELECT school, status FROM film_offer_claims WHERE prospect_id = ${p.id} ORDER BY created_at`; } catch (e) {}
  let [a] = await sql`SELECT token, status FROM assessments WHERE kind = 'full' AND prospect_id = ${p.id} ORDER BY created_at DESC LIMIT 1`;
  const out = {
    role: acct.role,
    prospect: { id: p.id, name: p.name, school: p.school, position: p.position, classYear: p.class_year,
      height: p.height, weight: p.weight, hudlLink: p.hudl_link || null, filmLink: p.film_link || null,
      headshotUrl: p.headshot_key ? `${SCOUT}/.netlify/functions/frame?key=${encodeURIComponent(p.headshot_key)}` : null },
    offers: offers.map(o => o.school),
    claims
  };
  if (acct.role === 'athlete') {
    if (!a) {
      a = { token: token(), status: 'sent' };
      await sql`INSERT INTO assessments (token, prospect_id, athlete_name, school, position, kind, sent_by)
                VALUES (${a.token}, ${p.id}, ${p.name}, ${p.school}, ${p.position}, 'full', 'account')`;
    }
    let [f] = await sql`SELECT token FROM film_invites WHERE prospect_id = ${p.id} ORDER BY created_at DESC LIMIT 1`;
    if (!f) {
      f = { token: token() };
      await sql`INSERT INTO film_invites (token, prospect_id, sent_by) VALUES (${f.token}, ${p.id}, 'account')`;
    }
    out.filmUrl = `${APP}/film.html?t=${f.token}`;
    out.assessment = { status: a.status, url: a.status === 'complete' ? null : `${SCOUT}/assessment.html?t=${a.token}` };
  } else {
    out.assessment = { status: a ? a.status : 'sent' };
  }
  return ok(out);
}

async function admin(b) {
  switch (b.action) {
    case 'search': {
      const q = `%${s(b.q, 60) || ''}%`, k = `%${String(b.q || '').toLowerCase().replace(/[^a-z]/g, '') || '~'}%`;
      return ok({ players: await sql`SELECT id, name, school, position, class_year FROM prospects WHERE name ILIKE ${q} OR name_key LIKE ${k} ORDER BY name LIMIT 15` });
    }
    case 'addPlayer': {
      const name = s(b.name, 120);
      if (!name || name.length < 3) return fail(400, 'Name is required');
      const nk = name.toLowerCase().replace(/[^a-z]/g, ''), school = s(b.school, 160);
      /* same name, or same last name and first initial: ask before making a second record */
      const words = name.toLowerCase().split(/\s+/).map(w => w.replace(/[^a-z]/g, '')).filter(w => w && !/^(jr|sr|ii|iii|iv)$/.test(w));
      const like = words.length > 1 ? `${words[0][0]}%${words[words.length - 1]}%` : nk;
      if (!b.confirmed) {
        const matches = await sql`SELECT id, name, school, position, class_year FROM prospects WHERE name_key = ${nk} OR name_key LIKE ${like} ORDER BY name LIMIT 10`;
        if (matches.length) return ok({ matches });
      }
      const [p] = await sql`INSERT INTO prospects (name, name_key, school, position, class_year, level)
        VALUES (${name}, ${nk}, ${school}, ${s(b.position, 12)}, ${s(b.classYear, 8)}, 'HS') RETURNING id`;
      return ok({ id: p.id });
    }
    case 'photo': {
      const pid = parseInt(b.prospectId, 10), ct = String(b.contentType || '').toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(ct)) return fail(400, 'Use a JPG, PNG or WebP photo');
      const buf = Buffer.from(String(b.dataBase64 || ''), 'base64');
      if (!pid || !buf.length || buf.length > 4 * 1024 * 1024) return fail(400, 'Photo missing or too large');
      const [old] = await sql`SELECT headshot_key FROM prospects WHERE id = ${pid}`;
      if (!old) return fail(404, 'Player not found');
      const key = `headshot_${pid}_${Date.now()}`;
      await frameStore().set(key, buf, { metadata: { contentType: ct } });
      await sql`UPDATE prospects SET headshot_key = ${key}, updated_at = now() WHERE id = ${pid}`;
      if (old.headshot_key) { try { await frameStore().delete(old.headshot_key); } catch (e) {} }
      return ok({ saved: true });
    }
    case 'create': {
      const pid = parseInt(b.prospectId, 10), role = b.role === 'parent' ? 'parent' : 'athlete';
      const [p] = await sql`SELECT name FROM prospects WHERE id = ${pid || 0}`;
      if (!p) return fail(404, 'Pick a player first');
      let code = s(b.code, 60);
      if (code && norm(code).length < 12) return fail(400, 'A code needs at least 12 letters or numbers');
      if (!code) code = `${role === 'parent' ? 'PARENT' : 'ATHLETE'}-${[0, 1, 2].map(() => Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('')).join('-')}`;
      const [dup] = await sql`SELECT id FROM athlete_accounts WHERE code_hash = ${hash(code)}`;
      if (dup) return fail(400, 'That code is already in use');
      await sql`INSERT INTO athlete_accounts (code_hash, prospect_id, role) VALUES (${hash(code)}, ${pid}, ${role})`;
      return ok({ code, role, name: p.name });
    }
    case 'list':
      return ok({ accounts: await sql`SELECT a.id, a.role, a.created_at, a.last_login_at, p.name, p.school FROM athlete_accounts a JOIN prospects p ON p.id = a.prospect_id WHERE a.revoked_at IS NULL ORDER BY a.created_at DESC` });
    case 'revoke':
      await sql`UPDATE athlete_accounts SET revoked_at = now() WHERE id = ${parseInt(b.id, 10) || 0}`;
      return ok({ revoked: true });
    default: return fail(400, 'Unknown action');
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: HEADERS, body: '' };
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed');
  let b; try { b = JSON.parse(event.body || '{}'); } catch { return fail(400, 'Bad request'); }
  try {
    if (b.action && !isAdmin(event)) return fail(401, 'Sign in to admin first');
    await ensure();
    return b.action ? await admin(b) : await login(b.code);
  } catch (err) {
    console.error('athlete-account error:', err);
    return fail(500, 'Something went wrong');
  }
};
