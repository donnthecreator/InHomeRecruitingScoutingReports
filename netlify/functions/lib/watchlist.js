/* =====================================================================
   watchlist.js
   Transfer portal watch lists: one list per program, kept apart from
   the program's own Prospect Board (the list the school gave us) and
   from prospects/reports. Rows here hold public information only: name,
   school, size, eligibility, honors. Evaluations never go in this table,
   so nothing about an enrolled college player can leak through it.

   This repo is public. Never commit which program a list is for, or
   what a program told us it needs. STARTERS are generic player pools;
   admin chooses the program when loading one.
===================================================================== */
/* 'review' is ours alone: the portal feed leaves those rows out until an
   admin moves the player to any other status. */
const STATUSES = ['review', 'watch', 'announced', 'portal', 'committed'];

let ready = false;
async function ensure(sql) {
  if (ready) return;
  await sql`CREATE TABLE IF NOT EXISTS program_watchlist (
    id SERIAL PRIMARY KEY,
    program_code TEXT NOT NULL,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    position TEXT,
    school TEXT,
    conference TEXT,
    height TEXT,
    weight TEXT,
    years_left TEXT,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'watch',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (program_code, name_key))`;
  await sql`ALTER TABLE program_watchlist ADD COLUMN IF NOT EXISTS internal_note TEXT`;
  ready = true;
}

const clean = (v, max) => { const s = String(v == null ? '' : v).trim().slice(0, max); return s || null; };
const nameKey = (n) => String(n || '').toLowerCase().replace(/[^a-z]/g, '');

/* Adding a player already on the list leaves his row alone, so loading a
   starter twice never undoes an edit. Returns true when a row was added. */
async function addPlayer(sql, program, p) {
  const name = clean(p.name, 80), key = nameKey(name);
  if (!key) return false;
  const status = STATUSES.includes(p.status) ? p.status : 'review';
  const pos = clean(p.position, 8);
  const r = await sql`INSERT INTO program_watchlist
      (program_code, name, name_key, position, school, conference, height, weight, years_left, note, status, internal_note)
    VALUES (${program}, ${name}, ${key}, ${pos && pos.toUpperCase()}, ${clean(p.school, 80)}, ${clean(p.conference, 40)},
      ${clean(p.height, 10)}, ${clean(p.weight, 10)}, ${clean(p.yearsLeft, 20)}, ${clean(p.note, 300)}, ${status}, ${clean(p.internal, 300)})
    ON CONFLICT (program_code, name_key) DO NOTHING RETURNING id`;
  return r.length > 0;
}

/* Every row, with our own notes. Admin only; the portal feed uses visibleFor. */
async function listFor(sql, program) {
  return sql`SELECT id, name, position, school, conference, height, weight, years_left, note, status, internal_note, updated_at
    FROM program_watchlist WHERE program_code = ${program}
    ORDER BY position, CASE status WHEN 'portal' THEN 0 WHEN 'announced' THEN 1 WHEN 'watch' THEN 2 WHEN 'review' THEN 3 ELSE 4 END, name`;
}

/* What the school may see: nothing still in review, and never internal_note. */
async function visibleFor(sql, program) {
  return sql`SELECT id, name, position, school, conference, height, weight, years_left, note, status, updated_at
    FROM program_watchlist WHERE program_code = ${program} AND status <> 'review'
    ORDER BY position, CASE status WHEN 'portal' THEN 0 WHEN 'announced' THEN 1 WHEN 'watch' THEN 2 ELSE 3 END, name`;
}

const { STARTERS } = require('./watchlist-starters');

module.exports = { ensure, addPlayer, listFor, visibleFor, clean, nameKey, STATUSES, STARTERS };
