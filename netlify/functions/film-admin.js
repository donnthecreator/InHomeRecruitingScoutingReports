/* =====================================================================
   film-admin.js
   POST, admin token required (same as admin.html: Authorization Bearer).
   Hand-made Film Room content until scouts fill the feed on their own.

   { action: "list" }                         every hand-made post
   { action: "search", q }                    prospects by name
   { action: "create", kind, prospectId?, title?, body?, author?,
       videoUrl?, dataBase64?, contentType?, pinned? }
        kind clip  a video: uploaded file (<= 4MB) or a link (YouTube,
                   MP4, Hudl, X...). body = the take under it.
        kind take  a written take on a player, no video.
        kind post  an InHome post (board drop, call for players...).
   { action: "update", id, hidden?, pinned? }
   { action: "delete", id }

   Uploaded video goes to the 'inhome-frames' blob store under
   fr_<postId>_<time>, served by frame.js like every other clip.

   ENV: DATABASE_URL, ADMIN_SECRET
===================================================================== */
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');
const { frameStore } = require('./lib/blobs');
const sql = neon(process.env.DATABASE_URL);

const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const ok = (b) => ({ statusCode: 200, headers: HEADERS, body: JSON.stringify(b) });
const fail = (c, m) => ({ statusCode: c, headers: HEADERS, body: JSON.stringify({ error: m }) });
const s = (v, n) => (v === null || v === undefined) ? null : (String(v).trim().slice(0, n) || null);

const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const MAX_BYTES = 4 * 1024 * 1024;

function verifyAdmin(event) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return false;
  const header = (event.headers || {}).authorization || (event.headers || {}).Authorization || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  const [expiresStr, sig] = token.split('.');
  if (!expiresStr || !sig) return false;
  if (!Number(expiresStr) || Date.now() > Number(expiresStr)) return false;
  const expected = crypto.createHmac('sha256', secret).update(expiresStr).digest('hex');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function ensure() {
  await sql`CREATE TABLE IF NOT EXISTS film_posts (
    id SERIAL PRIMARY KEY,
    kind TEXT NOT NULL DEFAULT 'clip',
    prospect_id INTEGER,
    title TEXT,
    body TEXT,
    author TEXT,
    video_key TEXT,
    video_type TEXT,
    video_url TEXT,
    pinned BOOLEAN NOT NULL DEFAULT false,
    hidden BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
  await sql`ALTER TABLE film_posts ADD COLUMN IF NOT EXISTS category TEXT`;
  await sql`ALTER TABLE film_posts ADD COLUMN IF NOT EXISTS source TEXT`;
  await sql`CREATE TABLE IF NOT EXISTS film_invites (
    id SERIAL PRIMARY KEY, token TEXT UNIQUE NOT NULL, prospect_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'sent', sent_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), opened_at TIMESTAMPTZ, completed_at TIMESTAMPTZ)`;
  await sql`CREATE TABLE IF NOT EXISTS film_offer_claims (
    id SERIAL PRIMARY KEY, prospect_id INTEGER NOT NULL, school TEXT NOT NULL, source TEXT, url TEXT,
    status TEXT NOT NULL DEFAULT 'pending', created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed');
  if (!verifyAdmin(event)) return fail(401, 'Admin sign-in expired. Sign in again.');
  let b; try { b = JSON.parse(event.body || '{}'); } catch { return fail(400, 'Bad request'); }

  try {
    await ensure();
    switch (b.action) {
      case 'list': {
        const rows = await sql`
          SELECT f.*, p.name AS prospect_name, p.school, p.position, p.class_year
          FROM film_posts f LEFT JOIN prospects p ON p.id = f.prospect_id
          ORDER BY f.pinned DESC, f.created_at DESC LIMIT 300`;
        return ok({ posts: rows });
      }
      case 'search': {
        const q = s(b.q, 80);
        if (!q || q.length < 2) return ok({ prospects: [] });
        const like = '%' + q.replace(/[%_]/g, '') + '%';
        const rows = await sql`
          SELECT id, name, school, position, class_year FROM prospects
          WHERE name ILIKE ${like} OR school ILIKE ${like}
          ORDER BY name LIMIT 25`;
        return ok({ prospects: rows });
      }
      case 'create': {
        const kind = ['clip', 'take', 'post'].includes(b.kind) ? b.kind : null;
        if (!kind) return fail(400, 'kind must be clip, take or post');
        const prospectId = parseInt(b.prospectId, 10) || null;
        if (kind !== 'post' && !prospectId) return fail(400, 'Pick a player for this post');
        const body = s(b.body, 2000), title = s(b.title, 160), author = s(b.author, 80) || 'InHome';
        let videoUrl = s(b.videoUrl, 600);
        if (videoUrl && !/^https:\/\//i.test(videoUrl)) return fail(400, 'Video link must start with https://');
        if (kind === 'clip' && !videoUrl && !b.dataBase64) return fail(400, 'Add a video file or a video link');
        if (kind !== 'clip' && !body && !title) return fail(400, 'Write something for this post');

        let buf = null, type = null;
        if (b.dataBase64) {
          type = String(b.contentType || '').toLowerCase();
          if (!VIDEO_TYPES.includes(type)) return fail(400, 'Video must be MP4, MOV or WebM');
          buf = Buffer.from(String(b.dataBase64), 'base64');
          if (!buf.length || buf.length > MAX_BYTES) return fail(400, 'Video must be under 4 MB. Trim it to the rep.');
          videoUrl = null;
        }
        const [row] = await sql`
          INSERT INTO film_posts (kind, prospect_id, title, body, author, video_url, pinned)
          VALUES (${kind}, ${prospectId}, ${title}, ${body}, ${author}, ${videoUrl}, ${!!b.pinned})
          RETURNING id`;
        if (buf) {
          const key = `fr_${row.id}_${Date.now()}`;
          await frameStore().set(key, buf, { metadata: { contentType: type } });
          await sql`UPDATE film_posts SET video_key = ${key}, video_type = ${type} WHERE id = ${row.id}`;
        }
        return ok({ success: true, id: row.id });
      }
      case 'update': {
        const id = parseInt(b.id, 10); if (!id) return fail(400, 'id required');
        if (typeof b.hidden === 'boolean') await sql`UPDATE film_posts SET hidden = ${b.hidden} WHERE id = ${id}`;
        if (typeof b.pinned === 'boolean') await sql`UPDATE film_posts SET pinned = ${b.pinned} WHERE id = ${id}`;
        return ok({ success: true });
      }
      case 'delete': {
        const id = parseInt(b.id, 10); if (!id) return fail(400, 'id required');
        const [row] = await sql`DELETE FROM film_posts WHERE id = ${id} RETURNING video_key`;
        if (row && row.video_key) { try { await frameStore().delete(row.video_key); } catch (e) {} }
        return ok({ success: true });
      }
      /* ---- athlete film links ---- */
      case 'invite': {
        const prospectId = parseInt(b.prospectId, 10);
        if (!prospectId) return fail(400, 'Pick a player');
        const [p] = await sql`SELECT id, name FROM prospects WHERE id = ${prospectId}`;
        if (!p) return fail(404, 'Player not found');
        const [open] = await sql`SELECT token FROM film_invites WHERE prospect_id = ${prospectId} ORDER BY created_at DESC LIMIT 1`;
        const token = open ? open.token : crypto.randomBytes(16).toString('base64url');
        if (!open) await sql`INSERT INTO film_invites (token, prospect_id, sent_by) VALUES (${token}, ${prospectId}, 'admin')`;
        return ok({ token, name: p.name });
      }
      case 'invites': {
        const rows = await sql`
          SELECT i.token, i.status, i.created_at, i.opened_at, i.completed_at, p.id AS prospect_id, p.name, p.school, p.position, p.class_year,
                 (p.headshot_key IS NOT NULL) AS has_photo, (COALESCE(p.hudl_link, p.film_link) IS NOT NULL) AS has_film,
                 (SELECT count(*)::int FROM film_posts f WHERE f.prospect_id = p.id AND f.source = 'athlete') AS clips,
                 (SELECT count(*)::int FROM film_posts f WHERE f.prospect_id = p.id AND f.source = 'athlete' AND f.hidden) AS pending,
                 (SELECT count(*)::int FROM film_offer_claims c WHERE c.prospect_id = p.id AND c.status = 'pending') AS claims
          FROM film_invites i JOIN prospects p ON p.id = i.prospect_id
          ORDER BY COALESCE(i.completed_at, i.opened_at, i.created_at) DESC LIMIT 200`;
        return ok({ invites: rows });
      }
      case 'claims': {
        const rows = await sql`SELECT c.*, p.name, p.school FROM film_offer_claims c JOIN prospects p ON p.id = c.prospect_id
                               WHERE c.status = 'pending' ORDER BY c.created_at DESC LIMIT 200`;
        return ok({ claims: rows });
      }
      case 'confirmClaim':
      case 'dismissClaim': {
        const id = parseInt(b.id, 10); if (!id) return fail(400, 'id required');
        const [c] = await sql`SELECT * FROM film_offer_claims WHERE id = ${id}`;
        if (!c) return fail(404, 'Not found');
        if (b.action === 'dismissClaim') { await sql`UPDATE film_offer_claims SET status = 'dismissed' WHERE id = ${id}`; return ok({ success: true }); }
        const name = String(c.school).trim();
        const [prog] = await sql`SELECT school_key FROM programs WHERE lower(short_name) = ${name.toLowerCase()} OR lower(name) = ${name.toLowerCase()} OR upper(school_key) = ${name.toUpperCase()} LIMIT 1`;
        try { await sql`ALTER TABLE prospect_offers ADD COLUMN IF NOT EXISTS source TEXT`; } catch (e) {}
        try { await sql`ALTER TABLE prospect_offers ADD COLUMN IF NOT EXISTS source_url TEXT`; } catch (e) {}
        await sql`INSERT INTO prospect_offers (prospect_id, school_key, school_other, reported_by, source, source_url)
                  VALUES (${c.prospect_id}, ${prog ? prog.school_key : null}, ${prog ? null : name}, 'admin', ${c.source}, ${c.url})
                  ON CONFLICT (prospect_id, COALESCE(school_key, school_other)) DO UPDATE
                    SET reported_by = 'admin', source = COALESCE(EXCLUDED.source, prospect_offers.source), source_url = COALESCE(EXCLUDED.source_url, prospect_offers.source_url)`;
        await sql`UPDATE film_offer_claims SET status = 'confirmed' WHERE id = ${id}`;
        return ok({ success: true, matched: !!prog });
      }
      default:
        return fail(400, 'Unknown action');
    }
  } catch (err) {
    console.error('film-admin error:', err);
    return fail(500, err.message);
  }
};
