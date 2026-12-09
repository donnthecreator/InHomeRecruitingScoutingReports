/* =====================================================================
   list-program-watchlist.js
   GET /.netlify/functions/list-program-watchlist?program=CODE

   The "Portal Watch List" tab on the coach portal. Public information
   only (see lib/watchlist.js). The tab stays hidden for a program whose
   list is empty. CORS-open like list-program-prospects.js, because the
   portal lives on another domain.

   ENV: DATABASE_URL
===================================================================== */
const { neon } = require('@neondatabase/serverless');
const { logoMap, schoolKey } = require('./lib/logos');
const { ensure, visibleFor } = require('./lib/watchlist');
const sql = neon(process.env.DATABASE_URL);

const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };

exports.handler = async (event) => {
  const program = String((event.queryStringParameters || {}).program || '').trim().toUpperCase();
  if (!program) return { statusCode: 400, headers: HEADERS, body: JSON.stringify({ error: 'program required' }) };
  try {
    await ensure(sql);
    const rows = await visibleFor(sql, program);
    const h = event.headers || {};
    const base = `${h['x-forwarded-proto'] || 'https'}://${h['x-forwarded-host'] || h.host || 'inhomecollegescouts.com'}`;
    const logos = rows.length ? await logoMap(sql, base) : {};
    const players = rows.map(x => ({
      id: x.id, name: x.name, position: x.position, school: x.school, conference: x.conference,
      height: x.height, weight: x.weight, yearsLeft: x.years_left, note: x.note, status: x.status, level: x.level || 'G6',
      logoUrl: logos[schoolKey(x.school)] || null,
      photoUrl: x.photo_key ? `${base}/.netlify/functions/frame?key=${encodeURIComponent(x.photo_key)}` : null, updatedAt: x.updated_at
    }));
    return { statusCode: 200, headers: HEADERS, body: JSON.stringify({ program, count: players.length, players }) };
  } catch (err) {
    console.error('list-program-watchlist error:', err);
    return { statusCode: 500, headers: HEADERS, body: JSON.stringify({ error: 'Could not load the watch list' }) };
  }
};
