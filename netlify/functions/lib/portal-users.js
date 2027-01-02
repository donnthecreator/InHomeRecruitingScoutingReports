/* =====================================================================
   portal-users.js
   College coaches with their own portal code, managed from admin the
   way scouts are. One row per person. The code is what they type at
   the portal gate; `school` ties them to a program directory row so the
   portal can paint their colors and find their program's board.

   portal_views     every prospect profile a coach opened, by code
   portal_requests  every request a coach sent from the portal
===================================================================== */
const { neon } = require('@neondatabase/serverless');
const sql = neon(process.env.DATABASE_URL);

const HAYDE_PHILOSOPHY = `Source: text thread with Don, Dec 2-3, 2026.

WHERE HE RECRUITS
- Starts with championship and blue-blood programs: the top 20 teams in each classification in the region.
- Will not recruit or watch tape on kids from perennial losing programs. Will not spend the gas and an hour to see a 1-9 team.
- Breaks that rule only when he knows and trusts the coaches. Trust carries over: if Teddy Keaton trusts someone, Hayde trusts them, and Keaton's network is much wider than his own.
- Why: time and resources. He cannot recruit every school, and assistants on losing staffs cannot get it done.

HOW HE EVALUATES
- Wants tape against the toughest teams on a player's schedule. Production against bottom feeders does not get his attention.
- Recruits winners: at Allen University he had 27 kids with championship rings in one class, and most of them finished at Clark Atlanta.
- Not every player from a top program goes D1, and backups at winning programs can help a small college win.

HOW HE MOVES
- Does his diligence. Sometimes it takes a day or two, but he moves very fast.
- Takes a shot at top-end players even when they go D1 first, expecting to land some later as transfers.

ROSTER-BUILDING MODEL
- Build a large group of players from the area who can train together all summer, living on campus or within driving distance. Cites Keiser getting good quickly, and Quinn Gray at Albany State keeping 75 players on campus all summer his last year (conference title, historic D2 playoff run).
- Build an All-Star team, then find a way to keep out-of-state kids around for most of the summer. Most small programs cannot do it.

HOW INHOME APPLIES IT TO YOUR BOARD
- We lead with players from winning, top-20 programs (Thompson, Hoover, Hillcrest type schools).
- Film against the best opponent on the schedule comes first.
- Players from losing programs only come to you when we know and trust their coaches.
- Introductions route through Coach Keaton where it helps.`;

const SEEDS = [
  { key: 'coach-hayde-2026-12', code: 'HAYDE26', name: 'Michael Hayde', title: 'Recruiting Coordinator',
    school: 'Stillman', phone: '(863) 205-3353', note: HAYDE_PHILOSOPHY }
];

let ready = false;
async function ensure() {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS portal_users (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    title TEXT,
    school TEXT,
    email TEXT,
    phone TEXT,
    note TEXT,
    headshot_key TEXT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen TIMESTAMPTZ,
    sign_ins INTEGER NOT NULL DEFAULT 0)`;
  await sql`ALTER TABLE portal_users ADD COLUMN IF NOT EXISTS sms_opt_in BOOLEAN NOT NULL DEFAULT false`;
  await sql`ALTER TABLE portal_users ADD COLUMN IF NOT EXISTS sms_opt_in_at TIMESTAMPTZ`;
  await sql`ALTER TABLE portal_users ADD COLUMN IF NOT EXISTS sms_opt_in_how TEXT`;
  await sql`CREATE TABLE IF NOT EXISTS portal_texts (
    id SERIAL PRIMARY KEY,
    code TEXT,
    coach_name TEXT,
    to_phone TEXT,
    body TEXT,
    prospect_id INTEGER,
    prospect_name TEXT,
    sent BOOLEAN NOT NULL DEFAULT false,
    twilio_sid TEXT,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS portal_views (
    id SERIAL PRIMARY KEY,
    code TEXT NOT NULL,
    prospect_id INTEGER,
    prospect_name TEXT,
    prospect_school TEXT,
    viewed_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
  await sql`CREATE INDEX IF NOT EXISTS portal_views_code_idx ON portal_views (code, viewed_at DESC)`;
  await sql`CREATE TABLE IF NOT EXISTS portal_requests (
    id SERIAL PRIMARY KEY,
    code TEXT,
    viewer_name TEXT,
    program TEXT,
    from_name TEXT,
    kind TEXT,
    prospect TEXT,
    details TEXT,
    ncaa_period TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    admin_note TEXT,
    emailed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;

  /* One-time seeded coach profiles. Each key runs once ever, so a
     profile deleted from admin stays deleted. */
  await sql`CREATE TABLE IF NOT EXISTS portal_seeds (key TEXT PRIMARY KEY, ran_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
  for (const s of SEEDS) {
    const [done] = await sql`INSERT INTO portal_seeds (key) VALUES (${s.key}) ON CONFLICT (key) DO NOTHING RETURNING key`;
    if (!done) continue;
    /* Use the exact school spelling his head coach is saved under so the
       portal finds the same program board and colors. */
    let school = s.school;
    if (s.sameSchoolAs) {
      const [hc] = await sql`SELECT school FROM portal_users WHERE code = ${s.sameSchoolAs} LIMIT 1`;
      if (hc && hc.school) school = hc.school;
    }
    await sql`INSERT INTO portal_users (code, name, title, school, phone, note)
              VALUES (${s.code}, ${s.name}, ${s.title}, ${school}, ${s.phone}, ${s.note})
              ON CONFLICT (code) DO NOTHING`;
  }
  /* Repair (12/3/26): make sure Hayde's record carries the Stillman
     spelling the portal themes on, his title and his philosophy, even if
     the row was created by hand before the first seed ran. */
  const [fix] = await sql`INSERT INTO portal_seeds (key) VALUES ('coach-hayde-repair-1') ON CONFLICT (key) DO NOTHING RETURNING key`;
  if (fix) {
    const h = SEEDS[0];
    await sql`INSERT INTO portal_users (code, name, title, school, phone, note)
              VALUES (${h.code}, ${h.name}, ${h.title}, 'Stillman', ${h.phone}, ${h.note})
              ON CONFLICT (code) DO UPDATE SET school = 'Stillman', title = EXCLUDED.title,
                note = COALESCE(NULLIF(portal_users.note, ''), EXCLUDED.note),
                phone = COALESCE(portal_users.phone, EXCLUDED.phone)`;
  }
  /* Repair 2 (12/3/26): coach-facing wording of Hayde's philosophy.
     Only replaces the text the seed wrote, never an edit made in admin. */
  const [fix2] = await sql`INSERT INTO portal_seeds (key) VALUES ('coach-hayde-repair-2') ON CONFLICT (key) DO NOTHING RETURNING key`;
  if (fix2) {
    await sql`UPDATE portal_users SET note = ${SEEDS[0].note}
              WHERE code = 'HAYDE26' AND (note IS NULL OR note = '' OR note LIKE '%HOW INHOME WORKS WITH HIM%')`;
  }
  ready = true;
}

const cleanCode = (c) => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);

async function userByCode(code) {
  const c = cleanCode(code);
  if (!c) return null;
  await ensure();
  const [u] = await sql`SELECT * FROM portal_users WHERE code = ${c} LIMIT 1`;
  return u || null;
}

/* Email an outside address only works once REQUEST_FROM is on a domain
   verified in Resend. */
const mailReady = () => !!process.env.RESEND_API_KEY && !!process.env.REQUEST_FROM && !/resend\.dev/i.test(process.env.REQUEST_FROM);

/* Send Don (or `to`, when given) an email through Resend when RESEND_API_KEY is set. Without
   the key this quietly does nothing and returns false, so the request
   still lands in admin. */
async function sendMail({ subject, text, html, replyTo, to: toAddr }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const to = toAddr || process.env.REQUEST_EMAIL || 'drlee@inhomerecruiting.com';
  const from = process.env.REQUEST_FROM || 'InHome Portal <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, ...(html && { html }), ...(replyTo && { reply_to: replyTo }) })
    });
    if (!res.ok) { console.error('resend:', res.status, await res.text()); return false; }
    return true;
  } catch (e) { console.error('resend:', e.message); return false; }
}

module.exports = { sql, ensure, cleanCode, userByCode, sendMail, mailReady };
