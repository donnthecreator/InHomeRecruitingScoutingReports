/* =====================================================================
   list-program-prospects.js
   GET /.netlify/functions/list-program-prospects?program=MSST26

   The "Prospect Board" tab on the coach portal: every prospect a
   program asked us to look at, with scouting status. A prospect with a
   filed report carries that report's id, score, and tier so the portal
   can open it. One without is "Not yet scouted".

   Public and CORS-open like list-reports.js (the portal lives on a
   different domain). The program code is a portal access code; it is
   not a secret, and this returns nothing a signed-in coach could not
   already see.

   ENV: DATABASE_URL
===================================================================== */
const { neon } = require('@neondatabase/serverless');
const { logoMap, schoolKey } = require('./lib/logos');
const { glance } = require('./lib/diagnosis');
const { mbtiType } = require('./lib/assessment-banks');
const sql = neon(process.env.DATABASE_URL);
const { sportOf } = require('./lib/sports');

const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };

function siteBase(event) {
  const h = event.headers || {};
  const host = h['x-forwarded-host'] || h.host || 'inhomecollegescouts.com';
  const proto = h['x-forwarded-proto'] || 'https';
  return `${proto}://${host}`;
}
const frameUrl = (base, key) => key ? `${base}/.netlify/functions/frame?key=${encodeURIComponent(key)}` : null;

exports.handler = async (event) => {
  const program = String((event.queryStringParameters || {}).program || '').trim().toUpperCase();
  if (!program) return { statusCode: 400, headers: HEADERS, body: JSON.stringify({ error: 'program required' }) };
  const base = siteBase(event);

  try {
    /* A high school's board is its roster; the rows the coach has marked
       are the players he is actively pushing to colleges. */
    await sql`ALTER TABLE program_prospects ADD COLUMN IF NOT EXISTS is_prospect BOOLEAN NOT NULL DEFAULT false`;
    await sql`ALTER TABLE program_prospects ADD COLUMN IF NOT EXISTS board_position TEXT`;
    await sql`ALTER TABLE program_prospects ADD COLUMN IF NOT EXISTS board_height TEXT`;
    await sql`ALTER TABLE program_prospects ADD COLUMN IF NOT EXISTS board_weight TEXT`;
    const sport = sportOf(program);

    /* Rosters a school sent us are committed in lib/board-seeds.js. Each one
       loads itself the first time its program's board is opened, so a
       roster is live on the coach's portal as soon as it is pushed, with
       no admin step. Each seed loads once; edits after that are the
       coach's and the admin's. Only committed data is written here, never
       anything from the request. */
    try {
      const { SEEDS } = require('./lib/board-seeds');
      const mine = Object.keys(SEEDS).filter(k => String(SEEDS[k].program || '').toUpperCase() === program);
      if (mine.length) {
        await sql`CREATE TABLE IF NOT EXISTS board_seed_loads (seed_key TEXT PRIMARY KEY, loaded_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
        const done = await sql`SELECT seed_key FROM board_seed_loads WHERE seed_key = ANY(string_to_array(${mine.join(',')}, ','))`;
        const have = new Set(done.map(d => d.seed_key));
        const { importBoardRows } = require('./lib/board-import');
        for (const k of mine) {
          if (have.has(k)) continue;
          /* Claim it first so two coaches opening the board at once cannot
             both import. */
          const claim = await sql`INSERT INTO board_seed_loads (seed_key) VALUES (${k}) ON CONFLICT DO NOTHING RETURNING seed_key`;
          if (!claim.length) continue;
          try { await importBoardRows(sql, program, SEEDS[k].rows); }
          catch (e) { await sql`DELETE FROM board_seed_loads WHERE seed_key = ${k}`; console.error('seed load failed', k, e); }
        }
      }
    } catch (e) { console.error('seed autoload', e); }

    /* Committed removals (lib/board-seeds.js REMOVALS): take a player off
       this board once, and drop his prospect record when no report,
       assignment, assessment or other board still points at it. */
    try {
      const { REMOVALS } = require('./lib/board-seeds');
      const mine = Object.entries(REMOVALS || {}).filter(([, r]) => (r.programs || []).some(pc => String(pc).toUpperCase() === program));
      if (mine.length) {
        await sql`CREATE TABLE IF NOT EXISTS board_seed_loads (seed_key TEXT PRIMARY KEY, loaded_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
        for (const [k, r] of mine) {
          const key = k + '|' + program;
          const claim = await sql`INSERT INTO board_seed_loads (seed_key) VALUES (${key}) ON CONFLICT DO NOTHING RETURNING seed_key`;
          if (!claim.length) continue;
          try {
            const nameKey = String(r.name || '').toLowerCase().replace(/[^a-z]/g, '');
            const found = await sql`SELECT id FROM prospects WHERE name_key = ${nameKey} AND COALESCE(school,'') = ${r.school || ''}`;
            for (const pr of found) {
              await sql`DELETE FROM program_prospects WHERE upper(program_code) = ${program} AND prospect_id = ${pr.id}`;
              const [left] = await sql`SELECT
                  (SELECT count(*)::int FROM program_prospects WHERE prospect_id = ${pr.id})
                + (SELECT count(*)::int FROM reports WHERE prospect_id = ${pr.id})
                + (SELECT count(*)::int FROM scout_assignments WHERE prospect_id = ${pr.id}) AS n`;
              if (left && left.n === 0) await sql`DELETE FROM prospects WHERE id = ${pr.id}`;
            }
          } catch (e) { await sql`DELETE FROM board_seed_loads WHERE seed_key = ${key}`; console.error('removal failed', key, e); }
        }
      }
    } catch (e) { console.error('removals', e); }
    /* Latest report per prospect, if any. */
    const rows = await sql`
      SELECT pp.id AS link_id, pp.priority, pp.note, pp.added_at, pp.is_prospect,
             pp.board_position, pp.board_height, pp.board_weight,
             p.id AS prospect_id, p.name, p.school, p.position, p.position_label,
             p.class_year, p.home_city, p.home_state, p.level, p.height, p.weight,
             p.film_link, p.headshot_key,
             r.id AS report_id, r.inhome_score, r.recommendation_tier, r.archetype,
             r.scout_name, r.date_evaluated, r.created_at AS report_created_at
      FROM program_prospects pp
      JOIN prospects p ON p.id = pp.prospect_id
      LEFT JOIN LATERAL (
        SELECT id, inhome_score, recommendation_tier, archetype, scout_name, date_evaluated, created_at
        FROM reports
        WHERE prospect_id = p.id
        ORDER BY created_at DESC
        LIMIT 1
      ) r ON true
      WHERE upper(pp.program_code) = ${program}
      ORDER BY p.position, p.name`;

    /* Completed assessments, so the card can show Football IQ and how he learns
       without opening the profile. Score and learning style only: the written
       answers and the personality read stay on the full profile. */
    const iq = {};
    try {
      const ids = [...new Set(rows.map(x => x.prospect_id))];
      if (ids.length) {
        const as = await sql`SELECT prospect_id, score_pct, answers FROM assessments
                             WHERE status = 'complete' AND prospect_id = ANY(string_to_array(${ids.join(',')}, ',')::int[])
                             ORDER BY completed_at DESC`;
        as.forEach(a => {
          const pct = a.score_pct != null ? Math.round(Number(a.score_pct)) : null;
          const cur = iq[a.prospect_id] || (iq[a.prospect_id] = { fiq: null, learns: null });
          if (pct != null && (cur.fiq == null || pct > cur.fiq)) cur.fiq = pct;
          if (!cur.learns) { try { const g = glance(a.answers || {}, mbtiType(a.answers || {}), pct); cur.learns = g.learning ? g.learning.label : null; } catch (e) {} }
        });
      }
    } catch (e) { /* assessments table not created yet */ }

    const logos = await logoMap(sql, base);
    const board = rows.map(x => ({
      logoUrl: logos[schoolKey(x.school)] || null,
      prospectId: x.prospect_id,
      prospect: x.name,
      school: x.school,
      position: sport ? (x.board_position || null) : x.position,
      positionLabel: sport ? null : x.position_label,
      classYear: x.class_year,
      homeCity: x.home_city,
      homeState: x.home_state,
      level: x.level,
      height: sport ? (x.board_height || x.height) : x.height,
      weight: sport ? (x.board_weight || x.weight) : x.weight,
      filmLink: x.film_link,
      headshotUrl: frameUrl(base, x.headshot_key),
      priority: x.priority,
      note: x.note,
      addedAt: x.added_at,
      isProspect: !!x.is_prospect,
      fiq: (iq[x.prospect_id] || {}).fiq != null ? iq[x.prospect_id].fiq : null,
      learns: (iq[x.prospect_id] || {}).learns || null,
      status: x.report_id ? 'scouted' : 'pending',
      reportId: x.report_id || null,
      inhomeScore: x.inhome_score,
      recommendationTier: x.recommendation_tier,
      archetype: x.archetype,
      scoutName: x.scout_name,
      dateEvaluated: x.date_evaluated || x.report_created_at || null
    }));

    return { statusCode: 200, headers: HEADERS, body: JSON.stringify({ program, count: board.length, board }) };
  } catch (err) {
    console.error('list-program-prospects error:', err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: err.message }) };
  }
};
