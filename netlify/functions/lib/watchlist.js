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
const STATUSES = ['watch', 'announced', 'portal', 'committed'];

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
  ready = true;
}

const clean = (v, max) => { const s = String(v == null ? '' : v).trim().slice(0, max); return s || null; };
const nameKey = (n) => String(n || '').toLowerCase().replace(/[^a-z]/g, '');

/* Adding a player already on the list leaves his row alone, so loading a
   starter twice never undoes an edit. Returns true when a row was added. */
async function addPlayer(sql, program, p) {
  const name = clean(p.name, 80), key = nameKey(name);
  if (!key) return false;
  const status = STATUSES.includes(p.status) ? p.status : 'watch';
  const pos = clean(p.position, 8);
  const r = await sql`INSERT INTO program_watchlist
      (program_code, name, name_key, position, school, conference, height, weight, years_left, note, status)
    VALUES (${program}, ${name}, ${key}, ${pos && pos.toUpperCase()}, ${clean(p.school, 80)}, ${clean(p.conference, 40)},
      ${clean(p.height, 10)}, ${clean(p.weight, 10)}, ${clean(p.yearsLeft, 20)}, ${clean(p.note, 300)}, ${status})
    ON CONFLICT (program_code, name_key) DO NOTHING RETURNING id`;
  return r.length > 0;
}

async function listFor(sql, program) {
  return sql`SELECT id, name, position, school, conference, height, weight, years_left, note, status, updated_at
    FROM program_watchlist WHERE program_code = ${program}
    ORDER BY position, CASE status WHEN 'portal' THEN 0 WHEN 'announced' THEN 1 WHEN 'watch' THEN 2 ELSE 3 END, name`;
}

/* Checked against rosters, conference releases and news on 2026-12-09.
   yearsLeft is an estimate from enrollment year under the five-year rule. */
const STARTERS = {
  'G6-LT-S-2027': {
    label: 'G6 left tackles and safeties (Dec 2026)',
    rows: [
      { name: 'Hayden Christman', position: 'LT', school: 'Louisiana Tech', conference: 'Sun Belt', height: '6-6', weight: '331', yearsLeft: 'Est. 1', note: 'First team All-Sun Belt. 13 starts at left tackle.' },
      { name: 'Johnny Williams IV', position: 'LT', school: 'North Texas', conference: 'American', height: '6-7', weight: '329', yearsLeft: 'Est. 1', note: 'First team all-conference (American). Previously at Missouri and West Virginia.' },
      { name: 'Lance Johnson', position: 'LT', school: 'Jacksonville State', conference: 'Conference USA', height: '6-4', weight: '290', yearsLeft: 'Est. 3', note: 'First team All-CUSA as a sophomore. Birmingham, Ala. (Ramsay HS).' },
      { name: 'Jo Pierce', position: 'S', school: 'UAB', conference: 'American', height: '6-2', weight: '210', yearsLeft: 'Est. 3', note: 'First team all-conference (American) as a redshirt freshman. Montgomery, Ala.' },
      { name: 'Kyon Conyers', position: 'S', school: 'Northern Illinois', conference: 'Mountain West', yearsLeft: 'Est. 2', note: '12 games, 71 tackles, 2.5 TFL, pick six. Previously at Long Island.' },
      { name: 'Jones Thomas', position: 'S', school: 'Wyoming', conference: 'Mountain West', height: '6-2', weight: '202', yearsLeft: 'Confirm', note: 'Honorable mention All-Mountain West. 70 tackles, 2 INT, 10 pass breakups.' },
      { name: 'Dylan Smith', position: 'S', school: 'Memphis', conference: 'American', height: '6-0', weight: '185', yearsLeft: 'Est. 1', note: 'Second team all-conference (American). Previously at Oklahoma State.' },
      { name: 'Isaiah Green', position: 'S', school: 'San Diego State', conference: 'Pac-12', yearsLeft: 'Est. 1', note: '13 games, 55 tackles, 2 INT. Previously at Portland State.' },
      { name: 'Avery Stuart', position: 'S', school: 'Ball State', conference: 'MAC', height: '6-1', weight: '206', yearsLeft: '1', status: 'announced', note: 'Announced Dec 3 he will enter Jan 4. Three games, no stats in 2026. Previously at Kentucky. Montgomery, Ala.' }
    ]
  }
};

module.exports = { ensure, addPlayer, listFor, clean, nameKey, STATUSES, STARTERS };
