/* =====================================================================
   athlete-account.js
   One login per person, tied to one prospect record. Athletes and
   parents get different codes. Codes are looked up by hash, and kept
   encrypted (key from ADMIN_SECRET) so admin can show them again and
   email sign-in can open the page.

   Athlete/parent (from inhomerecruiting.com/athlete):
     POST { code }  -> profile, photo, offers, film and assessment status.
                       Only the athlete gets his upload and test links.
     Scouting reports and grades are never returned.
     POST { step:"ready" }               -> { email: true|false }
     POST { step:"password", email, password } -> { access } the page access code
     First sign-in, with the access code:
     POST { step:"status", code }              -> { needsEmail }
     POST { step:"link", code, email, password }  -> emails a 6 digit code
     POST { step:"linkVerify", code, email, pin } -> login is set up, with the
                                                  password given at link
     Forgot password (also works when no password was ever set):
     POST { step:"reset", email }              -> emails a 6 digit code. Same
                                                  reply if the email is unknown.
     POST { step:"resetVerify", email, password, pin } -> { access }

     Face ID and fingerprint (passkeys; the face never leaves the phone):
     POST { step:"faceStart" }                 -> { options } to sign in
     POST { step:"faceLogin", cred }           -> { access }
     POST { step:"faceAddStart", ticket }      -> { options } to turn it on
     POST { step:"faceAdd", ticket, cred }     -> { added }
     ticket comes back from password, linkVerify and resetVerify, for 10 minutes.

   Admin (athlete-accounts.html, admin token):
     POST { action:"search", q }
     POST { action:"addPlayer", name, school, position, classYear }
     POST { action:"photo", prospectId, dataBase64, contentType }
     POST { action:"create", prospectId, role, code?, email? }
     POST { action:"setCode", id, code }   save an older code so it shows
     POST { action:"setEmail", id, email }
     POST { action:"invite", id }          email them how to sign in
     POST { action:"list" }
     POST { action:"revoke", id }

   ENV: DATABASE_URL, ADMIN_SECRET, RESEND_API_KEY and REQUEST_FROM (email)
===================================================================== */
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');
const { frameStore } = require('./lib/blobs');
const { mailReady } = require('./lib/portal-users');
const { athleteMail } = require('./lib/athlete-mail');
const PAGES = require('./lib/athlete-pages');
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

const PAGE = 'https://inhomerecruiting.com/athlete';
const cleanEmail = (v) => { const e = String(v || '').trim().toLowerCase(); return e.length <= 200 && /^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/.test(e) ? e : null; };
const boxKey = () => crypto.createHash('sha256').update('athlete-code:' + process.env.ADMIN_SECRET).digest();
function seal(code) {
  if (!process.env.ADMIN_SECRET) return null;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', boxKey(), iv);
  const d = Buffer.concat([c.update(code, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64');
}
function unseal(v) {
  if (!v || !process.env.ADMIN_SECRET) return null;
  try {
    const b = Buffer.from(v, 'base64'), c = crypto.createDecipheriv('aes-256-gcm', boxKey(), b.subarray(0, 12));
    c.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([c.update(b.subarray(28)), c.final()]).toString('utf8');
  } catch (e) { return null; }
}
const pinHash = (acctId, pin, email) => crypto.createHmac('sha256', process.env.ADMIN_SECRET).update(`pin:${acctId}:${pin}:${email || ''}`).digest('hex');

/* passwords: scrypt with a salt per person, never stored or logged as typed */
const scrypt = (pw, salt) => new Promise((yes, no) => crypto.scrypt(pw.normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : yes(k)));
async function hashPass(pw) { const salt = crypto.randomBytes(16); return `s1$${salt.toString('base64')}$${(await scrypt(pw, salt)).toString('base64')}`; }
async function checkPass(pw, stored) {
  const [, salt, want] = String(stored || `s1$${'A'.repeat(22)}==$${'A'.repeat(43)}=`).split('$');
  const a = await scrypt(pw, Buffer.from(salt, 'base64')), b = Buffer.from(want, 'base64');
  return !!stored && a.length === b.length && crypto.timingSafeEqual(a, b);
}
function weakPass(v, email) {
  const pw = typeof v === 'string' ? v : '', low = pw.toLowerCase();
  if (pw.length < 8) return 'Use at least 8 characters for your password';
  if (pw.length > 200) return 'That password is too long';
  if (/^(.)\1+$/.test(pw) || /^(password|passw0rd|qwerty|football|iloveyou|12345678|abcd1234|letmein|inhome)[\d!]*$/.test(low) || low === email || low === email.split('@')[0]) return 'That password is too easy to guess. Try another.';
  return null;
}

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
  await sql`ALTER TABLE athlete_accounts ADD COLUMN IF NOT EXISTS code_enc TEXT`;
  await sql`ALTER TABLE athlete_accounts ADD COLUMN IF NOT EXISTS email TEXT`;
  await sql`ALTER TABLE athlete_accounts ADD COLUMN IF NOT EXISTS pass_hash TEXT`;
  await sql`ALTER TABLE athlete_accounts ADD COLUMN IF NOT EXISTS pass_tries INTEGER NOT NULL DEFAULT 0`;
  await sql`ALTER TABLE athlete_accounts ADD COLUMN IF NOT EXISTS pass_tried_at TIMESTAMPTZ`;
  await sql`ALTER TABLE athlete_accounts ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS athlete_accounts_email ON athlete_accounts (email) WHERE revoked_at IS NULL AND email IS NOT NULL`;
  await sql`CREATE TABLE IF NOT EXISTS athlete_login_pins (
    id SERIAL PRIMARY KEY, account_id INTEGER NOT NULL, pin_hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), used_at TIMESTAMPTZ)`;
  await sql`ALTER TABLE athlete_login_pins ADD COLUMN IF NOT EXISTS link_email TEXT`;
  await sql`ALTER TABLE athlete_login_pins ADD COLUMN IF NOT EXISTS pass_hash TEXT`;
  await sql`CREATE TABLE IF NOT EXISTS athlete_passkeys (
    id SERIAL PRIMARY KEY, account_id INTEGER NOT NULL, cred_id TEXT UNIQUE NOT NULL, public_key TEXT NOT NULL,
    counter BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_used_at TIMESTAMPTZ)`;
  await sql`CREATE TABLE IF NOT EXISTS athlete_used_challenges (h TEXT PRIMARY KEY, used_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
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

/* The account for a code. A code on the page list makes its own account the
   first time it is used. One that was turned off stays off. */
async function accountFor(code) {
  if (norm(code).length < 12) return null;
  const h = hash(code);
  const [found] = await sql`SELECT * FROM athlete_accounts WHERE code_hash = ${h}`;
  if (found) return found.revoked_at ? null : found;
  const row = PAGES.find(x => x.h === h);
  if (!row) return null;
  const raw = Buffer.from(row.d, 'base64'), dec = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update('page:' + norm(code)).digest(), raw.subarray(0, 12));
  dec.setAuthTag(raw.subarray(-16));
  const pg = JSON.parse(Buffer.concat([dec.update(raw.subarray(12, -16)), dec.final()]).toString('utf8'));
  const nk = pg.name.toLowerCase().replace(/[^a-z]/g, '');
  const same = await sql`SELECT id, school, class_year FROM prospects WHERE name_key = ${nk} ORDER BY id`;
  const word = pg.school.toLowerCase().split(/[\s-]+/)[0];
  const sure = same.filter(p => (!p.school || p.school.toLowerCase().includes(word)) && (!p.class_year || String(p.class_year) === pg.classYear));
  /* two records that both fit: leave it to admin instead of guessing */
  if (sure.length > 1) { console.error('athlete-account: more than one record for', pg.name); return null; }
  let pid = sure.length ? sure[0].id : null;
  if (!pid) {
    const [p] = await sql`INSERT INTO prospects (name, name_key, school, position, class_year, level)
      VALUES (${pg.name}, ${nk}, ${pg.school}, ${pg.position}, ${pg.classYear}, 'HS') RETURNING id`;
    pid = p.id;
  }
  await sql`INSERT INTO athlete_accounts (code_hash, code_enc, prospect_id, role) VALUES (${h}, ${seal(s(code, 60).toUpperCase())}, ${pid}, ${pg.role}) ON CONFLICT (code_hash) DO NOTHING`;
  const [made] = await sql`SELECT * FROM athlete_accounts WHERE code_hash = ${h} AND revoked_at IS NULL`;
  return made || null;
}

async function login(code) {
  const acct = await accountFor(code);
  if (!acct) return fail(404, 'No account for that code');
  const [p] = await sql`SELECT * FROM prospects WHERE id = ${acct.prospect_id}`;
  if (!p) return fail(404, 'Player not found');
  await sql`UPDATE athlete_accounts SET last_login_at = now() WHERE id = ${acct.id}`;
  if (!unseal(acct.code_enc)) await sql`UPDATE athlete_accounts SET code_enc = ${seal(s(code, 60).toUpperCase())} WHERE id = ${acct.id}`;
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

/* Face ID. Challenges and tickets are signed and timed, so nothing is stored
   until one is used. */
const RP = 'inhomerecruiting.com', ORIGINS = ['https://inhomerecruiting.com', 'https://www.inhomerecruiting.com'];
const sign = (kind, body) => crypto.createHmac('sha256', process.env.ADMIN_SECRET).update(`${kind}:${body}`).digest('base64url');
const stamp = (kind, id, mins) => { const b = `${id}.${Date.now() + mins * 60000}.${crypto.randomBytes(12).toString('base64url')}`; return `${b}.${sign(kind, b)}`; };
function unstamp(kind, v) {
  const m = /^((\d+)\.(\d+)\.[\w-]+)\.([\w-]+)$/.exec(typeof v === 'string' ? v : ''); if (!m) return null;
  const a = Buffer.from(m[4]), b = Buffer.from(sign(kind, m[1]));
  return a.length === b.length && crypto.timingSafeEqual(a, b) && Date.now() < Number(m[3]) ? Number(m[2]) : null;
}
const readChallenge = (c) => { try { return Buffer.from(c, 'base64url').toString('utf8'); } catch (e) { return ''; } };
async function burn(challenge) {
  await sql`DELETE FROM athlete_used_challenges WHERE used_at < now() - interval '1 day'`;
  const [x] = await sql`INSERT INTO athlete_used_challenges (h) VALUES (${crypto.createHash('sha256').update(challenge).digest('hex')}) ON CONFLICT DO NOTHING RETURNING h`;
  return !!x;
}
const signedIn = (acct, extra) => ok({ ...extra, ticket: stamp('ticket', acct.id, 10), who: acct.id });

async function faceStep(b) {
  const webauthn = require('@simplewebauthn/server'); /* loaded here so it can never stop a password sign-in */
  const no = fail(401, 'That did not work. Sign in with your email and password.');
  if (b.step === 'faceStart') {
    return ok({ options: await webauthn.generateAuthenticationOptions({ rpID: RP, userVerification: 'required', challenge: Buffer.from(stamp('face', 0, 10)) }) });
  }
  if (b.step === 'faceLogin') {
    const c = b.cred || {};
    const [k] = await sql`SELECT k.*, a.code_enc, a.revoked_at FROM athlete_passkeys k JOIN athlete_accounts a ON a.id = k.account_id WHERE k.cred_id = ${String(c.id || '').slice(0, 1400)}`;
    const access = k && !k.revoked_at && unseal(k.code_enc);
    if (!access) return no;
    let used = null, v;
    try {
      v = await webauthn.verifyAuthenticationResponse({ response: c, expectedOrigin: ORIGINS, expectedRPID: RP, requireUserVerification: true,
        expectedChallenge: (x) => { used = x; return unstamp('face', readChallenge(x)) === 0; },
        credential: { id: k.cred_id, publicKey: new Uint8Array(Buffer.from(k.public_key, 'base64')), counter: Number(k.counter) } });
    } catch (e) { return no; }
    if (!v.verified || !used || !await burn(used)) return no;
    await sql`UPDATE athlete_passkeys SET counter = ${v.authenticationInfo.newCounter}, last_used_at = now() WHERE id = ${k.id}`;
    return ok({ access });
  }
  const id = unstamp('ticket', b.ticket);
  const [acct] = await sql`SELECT a.id, a.email, a.role, p.name FROM athlete_accounts a JOIN prospects p ON p.id = a.prospect_id WHERE a.id = ${id || 0} AND a.revoked_at IS NULL AND a.pass_hash IS NOT NULL`;
  if (!acct) return fail(401, 'Sign in again to turn this on.');
  if (b.step === 'faceAddStart') {
    const have = await sql`SELECT cred_id FROM athlete_passkeys WHERE account_id = ${acct.id}`;
    return ok({ options: await webauthn.generateRegistrationOptions({ rpName: 'InHome', rpID: RP, userName: acct.email, userDisplayName: acct.role === 'parent' ? `${acct.name} (parent)` : acct.name,
      userID: new Uint8Array(Buffer.from(`athlete-account-${acct.id}`)), attestationType: 'none', challenge: Buffer.from(stamp('faceadd', acct.id, 10)),
      excludeCredentials: have.map(k => ({ id: k.cred_id })), authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' } }) });
  }
  if (b.step === 'faceAdd') {
    let used = null, v;
    try {
      v = await webauthn.verifyRegistrationResponse({ response: b.cred, expectedOrigin: ORIGINS, expectedRPID: RP, requireUserVerification: true,
        expectedChallenge: (x) => { used = x; return unstamp('faceadd', readChallenge(x)) === acct.id; } });
    } catch (e) { return fail(400, 'That did not work. You can still sign in with your password.'); }
    if (!v.verified || !used || !await burn(used)) return fail(400, 'That did not work. You can still sign in with your password.');
    const c = v.registrationInfo.credential;
    await sql`INSERT INTO athlete_passkeys (account_id, cred_id, public_key, counter) VALUES (${acct.id}, ${c.id}, ${Buffer.from(c.publicKey).toString('base64')}, ${c.counter}) ON CONFLICT (cred_id) DO NOTHING`;
    return ok({ added: true });
  }
  return fail(400, 'Unknown step');
}

/* email and password sign-in. 6 digit codes prove an email: good once, for
   10 minutes and 5 tries. */
async function emailStep(b) {
  const ready = mailReady() && !!process.env.ADMIN_SECRET;
  if (b.step === 'ready') return ok({ email: ready });
  if (!ready) return fail(503, 'Email sign-in is not on yet. Use your access code.');
  if (/^face/.test(b.step)) return faceStep(b);
  if (b.step === 'status') {
    const a = await accountFor(b.code);
    return ok({ needsEmail: !!a && !(a.email && a.email_verified_at && a.pass_hash) });
  }
  const email = cleanEmail(b.email);
  if (!email) return fail(400, 'Enter a valid email');
  const bad = fail(401, 'That code did not work. Use the newest email from us, or send a new code.');
  if (['link', 'resetVerify'].includes(b.step)) { const w = weakPass(b.password, email); if (w) return fail(400, w); }

  if (b.step === 'link' || b.step === 'linkVerify') {
    const a = await accountFor(b.code);
    if (!a) return fail(401, 'Sign in with your access code again');
    if (a.email && a.email_verified_at && (a.pass_hash || a.email !== email)) return fail(400, 'This login is already set up with an email. Ask InHome to change it.');
    if (await emailTaken(email, a.id)) return fail(400, 'That email is already used for another login. Use a different one.');
    if (b.step === 'link') {
      const r = await sendPin(a.id, email, email, await hashPass(b.password));
      if (r === 'wait') return fail(429, 'We just sent a code. Give it a minute, then try again.');
      return r ? ok({ sent: true }) : fail(502, 'That email did not send. Check the address, or skip this for now.');
    }
    const used = await usePin(a.id, b.pin, email);
    if (!used || !used.pass_hash) return bad;
    try { await sql`UPDATE athlete_accounts SET email = ${email}, email_verified_at = now(), pass_hash = ${used.pass_hash}, pass_tries = 0 WHERE id = ${a.id}`; }
    catch (e) { return fail(400, 'That email is already used for another login. Use a different one.'); }
    return signedIn(a, { linked: true });
  }

  const [acct] = await sql`SELECT * FROM athlete_accounts WHERE email = ${email} AND revoked_at IS NULL`;
  const access = acct && unseal(acct.code_enc);
  if (b.step === 'password') {
    const no = fail(401, 'That email and password did not match.');
    const pw = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
    if (!access || !acct.email_verified_at || !acct.pass_hash) { await checkPass(pw, null); return no; }
    /* 10 tries in 15 minutes, counted before checking so a burst still adds up */
    const [t] = await sql`UPDATE athlete_accounts SET
        pass_tries = CASE WHEN pass_tried_at > now() - interval '15 minutes' THEN pass_tries + 1 ELSE 1 END,
        pass_tried_at = CASE WHEN pass_tried_at > now() - interval '15 minutes' THEN pass_tried_at ELSE now() END
      WHERE id = ${acct.id} RETURNING pass_tries`;
    if (t.pass_tries > 10) { await checkPass(pw, null); return fail(401, 'That email and password did not match. After too many tries, wait 15 minutes or reset your password.'); }
    if (!await checkPass(pw, acct.pass_hash)) return no;
    await sql`UPDATE athlete_accounts SET pass_tries = 0 WHERE id = ${acct.id}`;
    return signedIn(acct, { access });
  }
  if (b.step === 'reset') {
    if (access) await sendPin(acct.id, email, 'reset');
    return ok({ sent: true });
  }
  if (b.step === 'resetVerify') {
    if (!access || !await usePin(acct.id, b.pin, 'reset')) return bad;
    await sql`UPDATE athlete_accounts SET email_verified_at = COALESCE(email_verified_at, now()), pass_hash = ${await hashPass(b.password)}, pass_tries = 0 WHERE id = ${acct.id}`;
    /* a reset can mean a lost phone, so old Face ID sign-ins stop working */
    await sql`DELETE FROM athlete_passkeys WHERE account_id = ${acct.id}`;
    return signedIn(acct, { access, reset: true });
  }
  return fail(400, 'Unknown step');
}

/* use is the new address being proved, or 'reset' for a forgotten password */
async function sendPin(acctId, to, use, passHash = null) {
  const [n] = await sql`SELECT count(*)::int AS hour, count(*) FILTER (WHERE created_at > now() - interval '45 seconds')::int AS recent
    FROM athlete_login_pins WHERE account_id = ${acctId} AND created_at > now() - interval '1 hour'`;
  if (n.hour >= 5 || n.recent) return 'wait';
  const pin = String(crypto.randomInt(1000000)).padStart(6, '0');
  await sql`INSERT INTO athlete_login_pins (account_id, pin_hash, link_email, pass_hash) VALUES (${acctId}, ${pinHash(acctId, pin, use)}, ${use}, ${passHash})`;
  const reset = use === 'reset';
  return athleteMail({ to, subject: reset ? 'Reset your InHome password' : 'Confirm your email for InHome',
    title: reset ? 'Reset your password' : 'Confirm your email', big: pin,
    lines: [`Enter this code on the InHome athlete portal to ${reset ? 'set your new password' : 'finish setting up your login'}. It works once and expires in 10 minutes.`],
    foot: 'If you did not ask for this, you can ignore this email. Do not share the code with anyone.' });
}
async function usePin(acctId, given, use) {
  const pin = String(given || '').replace(/\D/g, '');
  if (pin.length !== 6) return null;
  /* count the try first, so guesses sent at the same time still add up */
  const [row] = await sql`UPDATE athlete_login_pins SET tries = tries + 1
    WHERE id = (SELECT id FROM athlete_login_pins WHERE account_id = ${acctId} AND link_email IS NOT DISTINCT FROM ${use}::text ORDER BY id DESC LIMIT 1)
      AND used_at IS NULL AND tries < 5 AND created_at > now() - interval '10 minutes' RETURNING id, pin_hash, pass_hash`;
  if (!row || !crypto.timingSafeEqual(Buffer.from(row.pin_hash), Buffer.from(pinHash(acctId, pin, use)))) return null;
  const [won] = await sql`UPDATE athlete_login_pins SET used_at = now(), pass_hash = NULL WHERE id = ${row.id} AND used_at IS NULL RETURNING id`;
  return won ? row : null;
}

async function emailTaken(email, id) {
  const [r] = await sql`SELECT id FROM athlete_accounts WHERE email = ${email} AND revoked_at IS NULL AND id <> ${id}`;
  return !!r;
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
      const email = cleanEmail(b.email);
      if (s(b.email, 200) && !email) return fail(400, 'That email does not look right');
      if (email && await emailTaken(email, 0)) return fail(400, 'That email is already on another login');
      code = code.toUpperCase();
      await sql`INSERT INTO athlete_accounts (code_hash, code_enc, prospect_id, role, email) VALUES (${hash(code)}, ${seal(code)}, ${pid}, ${role}, ${email})`;
      return ok({ code, role, name: p.name });
    }
    case 'list': {
      const rows = await sql`SELECT a.id, a.role, a.created_at, a.last_login_at, a.email, a.email_verified_at, a.code_enc, (a.pass_hash IS NOT NULL) AS has_password, p.name, p.school FROM athlete_accounts a JOIN prospects p ON p.id = a.prospect_id WHERE a.revoked_at IS NULL ORDER BY p.name, a.role`;
      return ok({ emailReady: mailReady(), page: PAGE, accounts: rows.map(({ code_enc, ...r }) => ({ ...r, code: unseal(code_enc) })) });
    }
    case 'setCode': {
      const code = String(s(b.code, 60) || '').toUpperCase();
      const [r] = await sql`UPDATE athlete_accounts SET code_enc = ${seal(code)} WHERE id = ${parseInt(b.id, 10) || 0} AND code_hash = ${hash(code)} RETURNING id`;
      return r ? ok({ saved: true }) : fail(400, 'That is not the code for this login');
    }
    case 'setEmail': {
      const id = parseInt(b.id, 10) || 0, email = cleanEmail(b.email);
      if (s(b.email, 200) && !email) return fail(400, 'That email does not look right');
      if (email && await emailTaken(email, id)) return fail(400, 'That email is already on another login');
      await sql`UPDATE athlete_login_pins SET used_at = now() WHERE account_id = ${id} AND used_at IS NULL`;
      await sql`DELETE FROM athlete_passkeys WHERE account_id IN (SELECT id FROM athlete_accounts WHERE id = ${id} AND email IS DISTINCT FROM ${email}::text)`;
      await sql`UPDATE athlete_accounts SET email_verified_at = CASE WHEN email IS NOT DISTINCT FROM ${email}::text THEN email_verified_at END,
        pass_hash = CASE WHEN email IS NOT DISTINCT FROM ${email}::text THEN pass_hash END, email = ${email} WHERE id = ${id}`;
      return ok({ saved: true });
    }
    case 'invite': {
      if (!mailReady()) return fail(400, 'Email is not connected yet');
      const [a] = await sql`SELECT a.*, p.name FROM athlete_accounts a JOIN prospects p ON p.id = a.prospect_id WHERE a.id = ${parseInt(b.id, 10) || 0} AND a.revoked_at IS NULL`;
      if (!a || !a.email) return fail(400, 'Add an email first');
      if (!unseal(a.code_enc)) return fail(400, 'Save the access code first');
      if (a.pass_hash) return fail(400, 'This login is already set up');
      const whose = a.role === 'parent' ? `${a.name}'s` : 'Your';
      const sent = await athleteMail({ to: a.email, subject: `${whose} InHome game plan is ready`, title: `${whose} game plan is ready`,
        lines: ['Tap the button, then create your login with your email and a password. We will email you a code to confirm it is you.', 'After that, sign in any time at inhomerecruiting.com/athlete.'],
        button: { label: 'Set up your login', url: `${PAGE}#${unseal(a.code_enc)}` },
        foot: 'This link opens a private page. Please do not forward it.' });
      return sent ? ok({ sent: true }) : fail(502, 'The email did not send. Check Resend.');
    }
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
    return b.action ? await admin(b) : b.step ? await emailStep(b) : await login(b.code);
  } catch (err) {
    console.error('athlete-account error:', err);
    return fail(500, 'Something went wrong');
  }
};
