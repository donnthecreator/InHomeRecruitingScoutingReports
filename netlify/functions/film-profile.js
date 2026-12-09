/* =====================================================================
   film-profile.js
   The athlete's film onboarding link (film.html on the Film Room app).
   A token tied to one prospect; holding the link is the credential, the
   same pattern as profile-invite.js. Made from film-admin.html.

     GET  ?t=<token>                         profile, cut list, progress
     POST { t, action:"bio", fields }        position, class, height, weight
     POST { t, action:"photo", dataBase64, contentType }
     POST { t, action:"film", hudlLink, filmLink }      full game links
     POST { t, action:"clip", category, title?, videoUrl? | dataBase64, contentType }
     POST { t, action:"removeClip", id }     only his own, not yet approved
     POST { t, action:"offer", school, source, url? }
     POST { t, action:"done" }

   Athlete clips land in film_posts hidden (status pending) until Don
   approves them in film-admin. Offers land in film_offer_claims until
   Don confirms them; nothing an athlete sends reaches coaches unchecked.

   CORS-open: the page lives on the app's own domain.
   ENV: DATABASE_URL
===================================================================== */
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');
const { frameStore } = require('./lib/blobs');
const sql = neon(process.env.DATABASE_URL);

const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' };
const ok = (b) => ({ statusCode: 200, headers: HEADERS, body: JSON.stringify(b) });
const fail = (c, m) => ({ statusCode: c, headers: HEADERS, body: JSON.stringify({ error: m }) });
const s = (v, n) => (v === null || v === undefined) ? null : (String(v).trim().slice(0, n) || null);
const https = (v) => { const x = s(v, 600); return x && /^https:\/\//i.test(x) ? x : null; };

const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const MAX_VIDEO = 4 * 1024 * 1024;

/* The cut list a coach wants per position. One clip (or more) per item. */
const CUTS = {
  QB: [['qb_quick', 'Quick game', 'Three-step timing throws: slants, hitches, outs'], ['qb_inter', 'Intermediate', 'Dig, curl, seam: throws 10 to 20 yards'], ['qb_deep', 'Deep ball', 'Go routes and posts, 30+ yards in the air'], ['qb_pocket', 'Pocket movement', 'Climbing, sliding, keeping his eyes downfield'], ['qb_scramble', 'Off-platform / scramble', 'Throws on the run, extending plays']],
  RB: [['rb_inside', 'Inside run', 'Between the tackles, reading blocks'], ['rb_outside', 'Outside run', 'Stretch and toss, getting the edge'], ['rb_passpro', 'Pass protection', 'Picking up a blitzer'], ['rb_hands', 'Catching', 'Routes and catches out of the backfield'], ['rb_break', 'Breakaway', 'Long runs, top speed']],
  WR: [['wr_release', 'Release vs press', 'Beating a jam at the line'], ['wr_deep', 'Deep ball tracking', 'Tracking and finishing the long ball'], ['wr_5050', '50/50 ball', 'Contested catches over a defender'], ['wr_yac', 'Yards after catch', 'What he does with the ball in his hands'], ['wr_routes', 'Route running / speed cuts', 'Breaks at full speed, getting open'], ['wr_block', 'Blocking', 'Stalk and crack blocks']],
  TE: [['te_inline', 'In-line blocking', 'Down blocks and drive blocks'], ['te_routes', 'Routes', 'Getting open vs linebackers and safeties'], ['te_contest', 'Contested catch', 'Catches in traffic'], ['te_yac', 'Yards after catch', 'Breaking tackles after the catch']],
  OL: [['ol_passpro', 'Pass protection', 'Sets, hands, anchor vs a rusher'], ['ol_runblock', 'Run blocking', 'Drive and reach blocks, finishing'], ['ol_pull', 'Pulling', 'Pulls and kick-outs'], ['ol_second', 'Second level', 'Climbing to linebackers']],
  DL: [['dl_getoff', 'Get-off', 'First step at the snap'], ['dl_rush', 'Pass rush moves', 'Hands, counters, finishing at the QB'], ['dl_run', 'Run defense', 'Taking on blocks, holding the point'], ['dl_pursuit', 'Pursuit', 'Chasing plays down from behind']],
  LB: [['lb_runfit', 'Run fits', 'Reading, filling the gap, taking on blocks'], ['lb_cover', 'Coverage', 'Zone drops and man on backs and tight ends'], ['lb_blitz', 'Blitz', 'Timing and getting home'], ['lb_tackle', 'Tackling', 'Open-field and downhill tackles']],
  DB: [['db_press', 'Press man', 'Jamming and mirroring at the line'], ['db_off', 'Off man', 'Backpedal, breaks, staying in phase'], ['db_zone', 'Zone eyes', 'Reading the QB, breaking on the ball'], ['db_ball', 'Ball skills', 'Interceptions and pass breakups'], ['db_tackle', 'Tackling', 'Run support and open-field tackles']]
};
CUTS.ATH = [['ath_best', 'Best plays', 'Your top plays on either side of the ball'], ['ath_speed', 'Speed', 'Plays that show your top speed']];
const GROUP = { OT: 'OL', OG: 'OL', C: 'OL', IOL: 'OL', T: 'OL', G: 'OL', DE: 'DL', DT: 'DL', EDGE: 'DL', NT: 'DL',
  ILB: 'LB', OLB: 'LB', MLB: 'LB', CB: 'DB', S: 'DB', FS: 'DB', SS: 'DB', NB: 'DB', SAF: 'DB', HB: 'RB', FB: 'RB' };
const groupOf = (pos) => { const k = String(pos || '').toUpperCase().replace(/[^A-Z]/g, ''); const g = GROUP[k] || k; return CUTS[g] ? g : 'ATH'; };
const cutsFor = (pos) => CUTS[groupOf(pos)].map(([id, title, hint]) => ({ id, title, hint }));

async function ensure() {
  await sql`CREATE TABLE IF NOT EXISTS film_invites (
    id SERIAL PRIMARY KEY, token TEXT UNIQUE NOT NULL, prospect_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'sent', sent_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), opened_at TIMESTAMPTZ, completed_at TIMESTAMPTZ)`;
  await sql`CREATE TABLE IF NOT EXISTS film_posts (
    id SERIAL PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'clip', prospect_id INTEGER, title TEXT, body TEXT, author TEXT,
    video_key TEXT, video_type TEXT, video_url TEXT, pinned BOOLEAN NOT NULL DEFAULT false, hidden BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
  await sql`ALTER TABLE film_posts ADD COLUMN IF NOT EXISTS category TEXT`;
  await sql`ALTER TABLE film_posts ADD COLUMN IF NOT EXISTS source TEXT`;
  await sql`CREATE TABLE IF NOT EXISTS film_offer_claims (
    id SERIAL PRIMARY KEY, prospect_id INTEGER NOT NULL, school TEXT NOT NULL, source TEXT, url TEXT,
    status TEXT NOT NULL DEFAULT 'pending', created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
  await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS hudl_link TEXT`;
}

function base(event) {
  const h = event.headers || {};
  return `${h['x-forwarded-proto'] || 'https'}://${h['x-forwarded-host'] || h.host || 'inhomecollegescouts.com'}`;
}

async function snapshot(inv, event) {
  const fu = (k) => k ? `${base(event)}/.netlify/functions/frame?key=${encodeURIComponent(k)}` : null;
  const [p] = await sql`SELECT * FROM prospects WHERE id = ${inv.prospect_id}`;
  if (!p) return null;
  const clips = await sql`SELECT id, category, title, video_key, video_url, hidden, created_at FROM film_posts
                          WHERE prospect_id = ${p.id} AND kind = 'clip' AND (source = 'athlete' OR hidden = false) ORDER BY created_at`;
  const claims = await sql`SELECT id, school, source, url, status FROM film_offer_claims WHERE prospect_id = ${p.id} ORDER BY created_at`;
  let offers = [];
  try { offers = await sql`SELECT COALESCE(pg.short_name, o.school_other, o.school_key) AS school FROM prospect_offers o LEFT JOIN programs pg ON pg.school_key = o.school_key WHERE o.prospect_id = ${p.id}`; } catch (e) {}
  const cuts = cutsFor(p.position);
  const byCat = {};
  clips.forEach(c => { (byCat[c.category || 'other'] = byCat[c.category || 'other'] || []).push({
    id: c.id, title: c.title, status: c.hidden ? 'pending' : 'live', url: c.video_key ? fu(c.video_key) : c.video_url }); });
  const filled = cuts.filter(c => (byCat[c.id] || []).length).length;
  const checks = {
    bio: !!(p.position && p.class_year && p.height && p.weight),
    photo: !!p.headshot_key,
    film: !!(p.hudl_link || p.film_link),
    clips: filled >= Math.min(3, cuts.length)
  };
  const parts = [checks.bio, checks.photo, checks.film].filter(Boolean).length + (filled / cuts.length) * 2;
  return {
    status: inv.status,
    prospect: { id: p.id, name: p.name, school: p.school, position: p.position, classYear: p.class_year,
      height: p.height, weight: p.weight, hudlLink: p.hudl_link || null, filmLink: p.film_link || null, headshotUrl: fu(p.headshot_key) },
    group: groupOf(p.position),
    cuts: cuts.map(c => ({ ...c, clips: byCat[c.id] || [] })),
    extra: byCat.other || [],
    offers: offers.map(o => o.school),
    claims,
    checks,
    percent: Math.round((parts / 5) * 100)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: HEADERS, body: '' };
  try {
    await ensure();
    const qs = event.queryStringParameters || {};
    let b = {};
    if (event.httpMethod === 'POST') { try { b = JSON.parse(event.body || '{}'); } catch { return fail(400, 'Bad request'); } }
    const token = String(qs.t || b.t || '').trim();
    if (token.length < 12) return fail(400, 'Missing link');
    const [inv] = await sql`SELECT * FROM film_invites WHERE token = ${token}`;
    if (!inv) return fail(404, 'This link is not valid. Ask InHome for a new one.');
    const pid = inv.prospect_id;

    if (event.httpMethod === 'GET') {
      if (inv.status === 'sent') await sql`UPDATE film_invites SET status = 'started', opened_at = now() WHERE id = ${inv.id}`;
      const snap = await snapshot(inv, event);
      return snap ? ok(snap) : fail(404, 'Player not found');
    }
    if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed');

    switch (b.action) {
      case 'bio': {
        const f = b.fields || {};
        const pos = s(f.position, 12) ? String(f.position).toUpperCase().replace(/[^A-Z/]/g, '').slice(0, 12) : null;
        await sql`UPDATE prospects SET
          position = COALESCE(${pos}, position), class_year = COALESCE(${s(f.classYear, 8)}, class_year),
          height = COALESCE(${s(f.height, 12)}, height), weight = COALESCE(${s(f.weight, 12)}, weight),
          school = COALESCE(${s(f.school, 160)}, school), updated_at = now()
          WHERE id = ${pid}`;
        break;
      }
      case 'photo': {
        const ct = String(b.contentType || 'image/jpeg').toLowerCase();
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(ct)) return fail(400, 'Use a JPG or PNG photo');
        const buf = Buffer.from(String(b.dataBase64 || ''), 'base64');
        if (!buf.length || buf.length > 4 * 1024 * 1024) return fail(400, 'Photo is too large');
        const key = `headshot_${pid}_${Date.now()}`;
        const store = frameStore();
        await store.set(key, buf, { metadata: { contentType: ct } });
        const [old] = await sql`SELECT headshot_key FROM prospects WHERE id = ${pid}`;
        await sql`UPDATE prospects SET headshot_key = ${key}, updated_at = now() WHERE id = ${pid}`;
        if (old && old.headshot_key) { try { await store.delete(old.headshot_key); } catch (e) {} }
        break;
      }
      case 'film': {
        const hudl = https(b.hudlLink), film = https(b.filmLink);
        if (b.hudlLink && !hudl) return fail(400, 'Your Hudl link should start with https://');
        if (b.filmLink && !film) return fail(400, 'Your film link should start with https://');
        await sql`UPDATE prospects SET hudl_link = COALESCE(${hudl}, hudl_link), film_link = COALESCE(${film}, film_link), updated_at = now() WHERE id = ${pid}`;
        break;
      }
      case 'clip': {
        const [p] = await sql`SELECT name, position FROM prospects WHERE id = ${pid}`;
        const cuts = cutsFor(p.position);
        const cat = cuts.find(c => c.id === b.category) ? b.category : 'other';
        const label = s(b.title, 120) || (cuts.find(c => c.id === cat) || {}).title || 'Highlight';
        const [{ n }] = await sql`SELECT count(*)::int AS n FROM film_posts WHERE prospect_id = ${pid} AND source = 'athlete'`;
        if (n >= 40) return fail(400, 'That is the limit for now. InHome will review what you sent.');
        let url = null, buf = null, type = null;
        if (b.dataBase64) {
          type = String(b.contentType || '').toLowerCase();
          if (!VIDEO_TYPES.includes(type)) return fail(400, 'Video must be MP4 or MOV');
          buf = Buffer.from(String(b.dataBase64), 'base64');
          if (!buf.length || buf.length > MAX_VIDEO) return fail(400, 'Video must be under 4 MB. Trim it to just the play.');
        } else {
          url = https(b.videoUrl);
          if (!url) return fail(400, 'Paste a link that starts with https:// or upload the clip');
        }
        const [row] = await sql`INSERT INTO film_posts (kind, prospect_id, title, author, video_url, hidden, category, source)
                                VALUES ('clip', ${pid}, ${label}, ${p.name}, ${url}, true, ${cat}, 'athlete') RETURNING id`;
        if (buf) {
          const key = `fr_${row.id}_${Date.now()}`;
          await frameStore().set(key, buf, { metadata: { contentType: type } });
          await sql`UPDATE film_posts SET video_key = ${key}, video_type = ${type} WHERE id = ${row.id}`;
        }
        break;
      }
      case 'removeClip': {
        const id = parseInt(b.id, 10);
        const [row] = await sql`DELETE FROM film_posts WHERE id = ${id} AND prospect_id = ${pid} AND source = 'athlete' AND hidden = true RETURNING video_key`;
        if (row && row.video_key) { try { await frameStore().delete(row.video_key); } catch (e) {} }
        break;
      }
      case 'offer': {
        const school = s(b.school, 120);
        if (!school) return fail(400, 'Type the school');
        const [{ n }] = await sql`SELECT count(*)::int AS n FROM film_offer_claims WHERE prospect_id = ${pid}`;
        if (n >= 40) return fail(400, 'That is the limit for now.');
        await sql`INSERT INTO film_offer_claims (prospect_id, school, source, url) VALUES (${pid}, ${school}, ${s(b.source, 40)}, ${https(b.url)})`;
        break;
      }
      case 'done': {
        await sql`UPDATE film_invites SET status = 'completed', completed_at = now() WHERE id = ${inv.id}`;
        break;
      }
      default: return fail(400, 'Unknown action');
    }
    const fresh = (await sql`SELECT * FROM film_invites WHERE id = ${inv.id}`)[0];
    return ok(await snapshot(fresh, event));
  } catch (err) {
    console.error('film-profile error:', err);
    return fail(500, err.message);
  }
};

module.exports.CUTS = CUTS;
module.exports.cutsFor = cutsFor;
