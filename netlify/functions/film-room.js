/* =====================================================================
   film-room.js
   GET /.netlify/functions/film-room?code=<coach code>

   The Film Room timeline for the InHome app (inhomerecruitingapp).
   Newest first:
     clip   every EIS rep a scout tagged with a real clip (clip_<repId>),
            with the player, his InHome score and the scout's take on
            that rep (the rep's own written evaluation).
     offer  every offer on a prospect, with the school's logo and where
            the offer was reported (source + link when admin added one).

   Signed-in coaches only: a personal coach code (admin Coaches tab), a
   program access code, or a scout code. A wrong code gets 401 and no
   posts. CORS-open because the app is on its own domain.

   Nothing here exposes a scouting report, the assessment, or contact
   info. The app links to player.js for the profile, which keeps its
   own soft/full rules.

   ENV: DATABASE_URL
===================================================================== */
const { neon } = require('@neondatabase/serverless');
const { logoMap, schoolKey } = require('./lib/logos');
const sql = neon(process.env.DATABASE_URL);

const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
const iso = (v) => { if (!v) return null; const d = v instanceof Date ? v : new Date(v); return isNaN(d) ? null : d.toISOString(); };
const reply = (code, body) => ({ statusCode: code, headers: HEADERS, body: JSON.stringify(body) });

const SOURCE_LABELS = { x: 'X', twitter: 'X', on3: 'On3', '247': '247Sports', rivals: 'Rivals', instagram: 'Instagram',
  coach: 'Coach direct', hs_coach: 'HS coach', athlete: 'Athlete', parent: 'Parent', scout: 'InHome scout', media: 'Media', other: 'Other' };

async function whoIs(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return null;
  try {
    const [u] = await sql`SELECT name, title, school FROM portal_users WHERE upper(code) = ${code} AND COALESCE(active, true) LIMIT 1`;
    if (u) return { kind: 'coach', name: u.name, title: u.title || null, school: u.school || null };
  } catch (e) {}
  try {
    const [p] = await sql`SELECT short_name, name FROM programs WHERE upper(access_code) = ${code} AND COALESCE(active, true) LIMIT 1`;
    if (p) return { kind: 'program', name: p.short_name || p.name, title: null, school: p.short_name || p.name };
  } catch (e) {}
  try {
    const [s] = await sql`SELECT name, role FROM scouts WHERE upper(access_code) = ${code} AND COALESCE(active, true) LIMIT 1`;
    if (s) return { kind: 'scout', name: s.name, title: s.role || 'Scout', school: 'InHome' };
  } catch (e) {}
  return null;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: { ...HEADERS, 'Access-Control-Allow-Headers': 'Content-Type' }, body: '' };
  const qs = event.queryStringParameters || {};
  const h = event.headers || {};
  const base = `${h['x-forwarded-proto'] || 'https'}://${h['x-forwarded-host'] || h.host || 'inhomecollegescouts.com'}`;
  const frameUrl = (key) => key ? `${base}/.netlify/functions/frame?key=${encodeURIComponent(key)}` : null;

  try {
    const viewer = await whoIs(qs.code);
    if (!viewer) return reply(401, { error: 'Code not recognized' });
    if (qs.check) return reply(200, { viewer });

    try { await sql`ALTER TABLE prospect_offers ADD COLUMN IF NOT EXISTS source TEXT`; } catch (e) {}
    try { await sql`ALTER TABLE prospect_offers ADD COLUMN IF NOT EXISTS source_url TEXT`; } catch (e) {}

    const logos = await logoMap(sql, base);
    const posts = [];

    /* ---- clips ---- */
    const reports = await sql`
      SELECT r.id, r.prospect_id, r.prospect_name, r.position, r.class_year, r.school, r.home_state,
             r.inhome_score, r.scout_name, r.scout_role, r.raw, r.created_at,
             p.headshot_key, p.name AS p_name, p.school AS p_school, p.class_year AS p_class, p.position AS p_pos
      FROM reports r LEFT JOIN prospects p ON p.id = r.prospect_id
      ORDER BY r.created_at DESC
      LIMIT 400`;
    reports.forEach(r => {
      let raw = r.raw || {};
      if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (e) { raw = {}; } }
      (raw.eisReps || []).forEach(rep => {
        if (!rep || !rep.hasClip || !rep.id) return;
        const school = r.p_school || r.school || null;
        posts.push({
          type: 'clip',
          id: rep.id,
          at: iso(rep.tagged_at) || iso(r.created_at),
          prospectId: r.prospect_id || null,
          name: r.p_name || r.prospect_name,
          position: r.p_pos || r.position || rep.position || null,
          classYear: r.p_class || r.class_year || null,
          school, state: r.home_state || null,
          schoolLogo: logos[schoolKey(school)] || null,
          headshotUrl: frameUrl(r.headshot_key),
          score: r.inhome_score != null ? Math.round(Number(r.inhome_score)) : null,
          clipUrl: frameUrl('clip_' + rep.id),
          posterUrl: frameUrl(rep.id),
          situation: [rep.observed_action, rep.coverage].filter(Boolean).join(' · ') || null,
          take: rep.evaluation ? { scout: rep.scout || r.scout_name || 'InHome scout', role: r.scout_role || 'Scout', text: String(rep.evaluation) } : null
        });
      });
    });

    /* ---- offers ---- */
    try {
      const offers = await sql`
        SELECT o.id, o.prospect_id, o.school_key, o.school_other, to_char(o.offer_date,'YYYY-MM-DD') AS offer_date,
               o.reported_by, o.reported_at, o.source, o.source_url, o.status,
               p.name, p.position, p.class_year, p.school, p.home_state, p.headshot_key,
               prog.short_name, prog.name AS prog_name, prog.espn_logo_id, prog.primary_color,
               (SELECT count(*) FROM prospect_offers o2 WHERE o2.prospect_id = o.prospect_id) AS total
        FROM prospect_offers o
        JOIN prospects p ON p.id = o.prospect_id
        LEFT JOIN programs prog ON prog.school_key = o.school_key
        ORDER BY COALESCE(o.reported_at, o.offer_date::timestamptz) DESC NULLS LAST
        LIMIT 150`;
      offers.forEach(o => {
        const src = o.source ? String(o.source).toLowerCase() : null;
        posts.push({
          type: 'offer',
          id: 'offer_' + o.id,
          at: iso(o.reported_at) || iso(o.offer_date),
          offerDate: o.offer_date || null,
          prospectId: o.prospect_id,
          name: o.name, position: o.position || null, classYear: o.class_year || null,
          school: o.school || null, state: o.home_state || null,
          headshotUrl: frameUrl(o.headshot_key),
          offerSchool: o.short_name || o.prog_name || o.school_other || o.school_key,
          offerLogo: o.espn_logo_id ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${o.espn_logo_id}.png` : null,
          offerColor: o.primary_color || null,
          totalOffers: Number(o.total) || 1,
          verified: o.reported_by === 'admin',
          source: src ? (SOURCE_LABELS[src] || o.source) : null,
          sourceUrl: o.source_url || null
        });
      });
    } catch (e) { console.error('film-room offers:', e.message); }

    /* ---- hand-made posts from film-admin (pinned ones lead the feed) ---- */
    try {
      const made = await sql`
        SELECT f.id, f.kind, f.prospect_id, f.title, f.body, f.author, f.video_key, f.video_url, f.pinned, f.created_at,
               p.name, p.position, p.class_year, p.school, p.home_state, p.headshot_key,
               (SELECT max(r.inhome_score) FROM reports r WHERE r.prospect_id = f.prospect_id) AS score
        FROM film_posts f LEFT JOIN prospects p ON p.id = f.prospect_id
        WHERE f.hidden = false
        ORDER BY f.created_at DESC LIMIT 150`;
      made.forEach(f => {
        const link = f.video_url || null;
        const yt = link && (link.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/) || [])[1];
        const direct = link && /\.(mp4|mov|webm)(\?|$)/i.test(link);
        const school = f.school || null;
        posts.push({
          type: f.kind === 'clip' ? 'clip' : 'note',
          kind: f.kind,
          id: 'fp_' + f.id,
          at: iso(f.created_at),
          pinned: !!f.pinned,
          prospectId: f.prospect_id || null,
          name: f.name || null, position: f.position || null, classYear: f.class_year || null,
          school, state: f.home_state || null,
          schoolLogo: logos[schoolKey(school)] || null,
          headshotUrl: frameUrl(f.headshot_key),
          score: f.score != null ? Math.round(Number(f.score)) : null,
          clipUrl: f.video_key ? frameUrl(f.video_key) : (direct ? link : null),
          youtubeId: yt || null,
          linkUrl: (!f.video_key && !direct && !yt) ? link : null,
          situation: f.title || null,
          title: f.title || null,
          text: f.body || null,
          take: (f.kind === 'clip' && f.body) ? { scout: f.author || 'InHome', role: 'InHome', text: f.body } : null,
          author: f.author || 'InHome'
        });
      });
    } catch (e) { /* film_posts not created until the first hand-made post */ }

    posts.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.at || '').localeCompare(String(a.at || '')));
    return reply(200, { viewer, posts: posts.slice(0, 300) });
  } catch (err) {
    console.error('film-room error:', err);
    return reply(500, { error: err.message });
  }
};
