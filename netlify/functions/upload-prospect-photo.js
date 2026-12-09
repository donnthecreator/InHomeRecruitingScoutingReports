/* =====================================================================
   upload-prospect-photo.js
   Deploy to: netlify/functions/upload-prospect-photo.js  (reports repo)

   POST JSON:
     { prospectId, accessCode, kind: "headshot" | "wingspan" | "measure",
       dataBase64?, contentType?, wingspan? }

   kind headshot/wingspan: stores the image in the same Netlify Blobs
     store frame.js reads ('inhome-frames') under a VERSIONED key
     (p<id>_<kind>_<timestamp>), writes that key onto the prospect row,
     then best-effort deletes the previous blob. Versioning matters:
     frame.js sends a 1-year immutable cache header, so overwriting a
     fixed key would leave stale photos in browsers forever.
   kind measure: saves the wingspan measurement text only, no image.

   Auth: scout access code resolved server side, same pattern as the
   other write endpoints. Size cap 4MB binary; the page resizes on the
   phone before upload so real payloads are ~200KB.

   ENV: DATABASE_URL
===================================================================== */
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');
const { frameStore } = require('./lib/blobs');
const sql = neon(process.env.DATABASE_URL);

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const fail = (code, msg) => ({ statusCode: code, headers: JSON_HEADERS, body: JSON.stringify({ error: msg }) });

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 4 * 1024 * 1024;

/* Same token check as admin-data.js. Lets the admin panel upload photos
   for any prospect without holding a scout access code. */
function verifyAdmin(event) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return false;
  const header = event.headers.authorization || event.headers.Authorization || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  const [expiresStr, sig] = token.split('.');
  if (!expiresStr || !sig) return false;
  if (!Number(expiresStr) || Date.now() > Number(expiresStr)) return false;
  const expected = crypto.createHmac('sha256', secret).update(expiresStr).digest('hex');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function resolveScout(accessCode) {
  if (!accessCode || !String(accessCode).trim()) return null;
  const rows = await sql`
    SELECT scout_id, name FROM scouts
    WHERE upper(access_code) = ${String(accessCode).trim().toUpperCase()}
    LIMIT 1`;
  return rows.length ? rows[0] : null;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return fail(405, 'Method not allowed');

  let payload;
  try { payload = JSON.parse(event.body || '{}'); }
  catch { return fail(400, 'Bad request'); }

  const kind = payload.kind;
  if (!['headshot', 'wingspan', 'measure', 'schoollogo', 'scoutphoto', 'scoutcover', 'coachphoto', 'transcript', 'background', 'watchphoto'].includes(kind)) {
    return fail(400, 'kind must be headshot, wingspan, measure, schoollogo, scoutphoto, scoutcover, coachphoto, transcript, background, or watchphoto');
  }

  let scout = await resolveScout(payload.accessCode);
  if (!scout && verifyAdmin(event)) scout = { scout_id: 'admin', name: 'Admin' };
  if (!scout) return fail(401, 'Invalid access code');

  /* ------- scout's own photo (the scout, or admin for any scout) ------- */
  if (kind === 'scoutphoto' || kind === 'scoutcover') {
    const col = kind === 'scoutcover' ? 'cover_key' : 'headshot_key';
    const target = scout.scout_id === 'admin' ? String(payload.scoutId || '') : scout.scout_id;
    if (!target) return fail(400, 'scoutId required');
    const contentType = payload.contentType || 'image/jpeg';
    if (!ALLOWED_TYPES.includes(contentType)) return fail(400, 'Only JPEG, PNG, or WebP images');
    if (!payload.dataBase64) return fail(400, 'dataBase64 required');
    let buf; try { buf = Buffer.from(payload.dataBase64, 'base64'); } catch { return fail(400, 'Bad image data'); }
    if (!buf.length || buf.length > MAX_BYTES) return fail(413, 'Image too large');
    try {
      await sql`ALTER TABLE scouts ADD COLUMN IF NOT EXISTS headshot_key TEXT`;
      await sql`ALTER TABLE scouts ADD COLUMN IF NOT EXISTS cover_key TEXT`;
      const store = frameStore();
      const key = `scout_${kind === 'scoutcover' ? 'cover_' : ''}${target.replace(/[^A-Za-z0-9_-]/g, '')}_${Date.now()}`;
      await store.set(key, buf, { metadata: { contentType } });
      const [old] = await sql`SELECT headshot_key, cover_key FROM scouts WHERE scout_id = ${target}`;
      if (kind === 'scoutcover') await sql`UPDATE scouts SET cover_key = ${key} WHERE scout_id = ${target}`;
      else await sql`UPDATE scouts SET headshot_key = ${key} WHERE scout_id = ${target}`;
      const prev = old ? old[col] : null;
      if (prev) { try { await store.delete(prev); } catch (e) {} }
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, key, url: '/.netlify/functions/frame?key=' + encodeURIComponent(key) }) };
    } catch (err) { console.error('scout photo error:', err); return fail(500, err.message); }
  }

  /* ------- portal watch list player's photo (admin) -------
     Shown on his watch-list card in admin and on the program's portal.
     { kind:'watchphoto', id, dataBase64, contentType } or { kind:'watchphoto', id, remove:true } */
  if (kind === 'watchphoto') {
    if (scout.scout_id !== 'admin') return fail(403, 'Admin only');
    const id = parseInt(payload.id, 10);
    if (!id) return fail(400, 'id required');
    const wl = require('./lib/watchlist'); await wl.ensure(sql);
    const [row] = await sql`SELECT id, photo_key FROM program_watchlist WHERE id = ${id}`;
    if (!row) return fail(404, 'He is no longer on this list');
    const store = frameStore();
    if (payload.remove) {
      await sql`UPDATE program_watchlist SET photo_key = NULL, updated_at = now() WHERE id = ${id}`;
      if (row.photo_key) { try { await store.delete(row.photo_key); } catch (e) {} }
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, removed: true }) };
    }
    const contentType = payload.contentType || 'image/jpeg';
    if (!ALLOWED_TYPES.includes(contentType)) return fail(400, 'Only JPEG, PNG, or WebP images');
    if (!payload.dataBase64) return fail(400, 'dataBase64 required');
    let buf; try { buf = Buffer.from(payload.dataBase64, 'base64'); } catch { return fail(400, 'Bad image data'); }
    if (!buf.length || buf.length > MAX_BYTES) return fail(413, 'Image too large');
    try {
      const key = `watch_${id}_${Date.now()}`;
      await store.set(key, buf, { metadata: { contentType } });
      await sql`UPDATE program_watchlist SET photo_key = ${key}, updated_at = now() WHERE id = ${id}`;
      if (row.photo_key) { try { await store.delete(row.photo_key); } catch (e) {} }
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, key, url: '/.netlify/functions/frame?key=' + encodeURIComponent(key) }) };
    } catch (err) { console.error('watch photo error:', err); return fail(500, err.message); }
  }

  /* ------- college coach's photo (admin) ------- */
  if (kind === 'coachphoto') {
    if (scout.scout_id !== 'admin') return fail(403, 'Admin only');
    const pu = require('./lib/portal-users');
    const code = pu.cleanCode(payload.code);
    if (!code) return fail(400, 'code required');
    const contentType = payload.contentType || 'image/jpeg';
    if (!ALLOWED_TYPES.includes(contentType)) return fail(400, 'Only JPEG, PNG, or WebP images');
    if (!payload.dataBase64) return fail(400, 'dataBase64 required');
    let buf; try { buf = Buffer.from(payload.dataBase64, 'base64'); } catch { return fail(400, 'Bad image data'); }
    if (!buf.length || buf.length > MAX_BYTES) return fail(413, 'Image too large');
    try {
      await pu.ensure();
      const store = frameStore();
      const key = `coach_${code}_${Date.now()}`;
      await store.set(key, buf, { metadata: { contentType } });
      const [old] = await pu.sql`SELECT headshot_key FROM portal_users WHERE code = ${code}`;
      if (!old) return fail(404, 'No coach with that code');
      await pu.sql`UPDATE portal_users SET headshot_key = ${key} WHERE code = ${code}`;
      if (old.headshot_key) { try { await store.delete(old.headshot_key); } catch (e) {} }
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, key, url: '/.netlify/functions/frame?key=' + encodeURIComponent(key) }) };
    } catch (err) { console.error('coach photo error:', err); return fail(500, err.message); }
  }

  /* ------- background report (admin only, confidential) -------
     Character/background notes from sources. Stored under a bg_ key that
     frame.js refuses to serve; the only way to read it back is
     background-file.js with an admin token. Never on the portal or public
     profile. */
  if (kind === 'background') {
    if (scout.scout_id !== 'admin') return fail(403, 'Admin only');
    const prospectId = parseInt(payload.prospectId, 10);
    if (!prospectId) return fail(400, 'prospectId required');
    await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS background_key TEXT`;
    await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS background_name TEXT`;
    await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS background_at TIMESTAMPTZ`;
    const [row] = await sql`SELECT id, background_key FROM prospects WHERE id = ${prospectId}`;
    if (!row) return fail(404, 'Prospect not found');
    const store = frameStore();
    if (payload.remove) {
      if (row.background_key) { try { await store.delete(row.background_key); } catch (e) {} }
      await sql`UPDATE prospects SET background_key = NULL, background_name = NULL, background_at = NULL WHERE id = ${prospectId}`;
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, removed: true }) };
    }
    const contentType = payload.contentType || 'application/pdf';
    if (!['application/pdf', ...ALLOWED_TYPES].includes(contentType)) return fail(400, 'Background report must be a PDF, JPEG, PNG, or WebP');
    if (!payload.dataBase64) return fail(400, 'dataBase64 required');
    let buf; try { buf = Buffer.from(payload.dataBase64, 'base64'); } catch { return fail(400, 'Bad file data'); }
    if (!buf.length || buf.length > 10 * 1024 * 1024) return fail(413, 'File too large (10MB max)');
    try {
      const key = `bg_${prospectId}_${crypto.randomBytes(8).toString('hex')}${contentType === 'application/pdf' ? '.pdf' : ''}`;
      const name = String(payload.fileName || 'background-report').replace(/[^\w .()-]/g, '').slice(0, 120) || 'background-report';
      await store.set(key, buf, { metadata: { contentType, fileName: name } });
      await sql`UPDATE prospects SET background_key = ${key}, background_name = ${name}, background_at = now() WHERE id = ${prospectId}`;
      if (row.background_key) { try { await store.delete(row.background_key); } catch (e) {} }
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, key, name }) };
    } catch (err) { console.error('background upload error:', err); return fail(500, err.message); }
  }

  /* ------- transcript (admin only): a PDF or a photo of it ------- */
  if (kind === 'transcript') {
    if (scout.scout_id !== 'admin') return fail(403, 'Admin only');
    const prospectId = parseInt(payload.prospectId, 10);
    if (!prospectId) return fail(400, 'prospectId required');
    await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS transcript_key TEXT`;
    await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS transcript_name TEXT`;
    await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS transcript_at TIMESTAMPTZ`;
    const [row] = await sql`SELECT id, transcript_key FROM prospects WHERE id = ${prospectId}`;
    if (!row) return fail(404, 'Prospect not found');
    const store = frameStore();
    if (payload.remove) {
      if (row.transcript_key) { try { await store.delete(row.transcript_key); } catch (e) {} }
      await sql`UPDATE prospects SET transcript_key = NULL, transcript_name = NULL, transcript_at = NULL WHERE id = ${prospectId}`;
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, removed: true }) };
    }
    const contentType = payload.contentType || 'application/pdf';
    if (!['application/pdf', ...ALLOWED_TYPES].includes(contentType)) return fail(400, 'Transcript must be a PDF, JPEG, PNG, or WebP');
    if (!payload.dataBase64) return fail(400, 'dataBase64 required');
    let buf; try { buf = Buffer.from(payload.dataBase64, 'base64'); } catch { return fail(400, 'Bad file data'); }
    if (!buf.length || buf.length > 10 * 1024 * 1024) return fail(413, 'Transcript file too large (10MB max)');
    try {
      const key = `transcript_${prospectId}_${Date.now()}${contentType === 'application/pdf' ? '.pdf' : ''}`;
      const name = String(payload.fileName || 'transcript').replace(/[^\w .()-]/g, '').slice(0, 120) || 'transcript';
      await store.set(key, buf, { metadata: { contentType, fileName: name } });
      await sql`UPDATE prospects SET transcript_key = ${key}, transcript_name = ${name}, transcript_at = now() WHERE id = ${prospectId}`;
      if (row.transcript_key) { try { await store.delete(row.transcript_key); } catch (e) {} }
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, key, name, url: '/.netlify/functions/frame?key=' + encodeURIComponent(key) }) };
    } catch (err) { console.error('transcript upload error:', err); return fail(500, err.message); }
  }

  /* ------- school logo (admin) ------- */
  if (kind === 'schoollogo') {
    if (scout.scout_id !== 'admin') return fail(403, 'Admin only');
    const logos = require('./lib/logos');
    const school = String(payload.school || '').trim();
    const sk = logos.schoolKey(school);
    if (!sk) return fail(400, 'school required');
    const contentType = payload.contentType || 'image/png';
    if (!ALLOWED_TYPES.includes(contentType)) return fail(400, 'Only JPEG, PNG, or WebP images');
    if (!payload.dataBase64) return fail(400, 'dataBase64 required');
    let buf; try { buf = Buffer.from(payload.dataBase64, 'base64'); } catch { return fail(400, 'Bad image data'); }
    if (!buf.length || buf.length > MAX_BYTES) return fail(413, 'Image too large');
    try {
      await logos.ensureTable(sql);
      const store = frameStore();
      const key = `logo_${sk}_${Date.now()}`;
      await store.set(key, buf, { metadata: { contentType } });
      const [old] = await sql`SELECT blob_key FROM school_logos WHERE school_key = ${sk}`;
      await sql`INSERT INTO school_logos (school_key, display_name, blob_key, updated_at) VALUES (${sk}, ${school}, ${key}, now())
                ON CONFLICT (school_key) DO UPDATE SET display_name = EXCLUDED.display_name, blob_key = EXCLUDED.blob_key, updated_at = now()`;
      if (old && old.blob_key) { try { await store.delete(old.blob_key); } catch (e) {} }
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, key, schoolKey: sk, url: '/.netlify/functions/frame?key=' + encodeURIComponent(key) }) };
    } catch (err) { console.error('school logo error:', err); return fail(500, err.message); }
  }

  const prospectId = parseInt(payload.prospectId, 10);
  if (!prospectId) return fail(400, 'prospectId required');

  try {
    const [prospect] = await sql`
      SELECT id, headshot_key, wingspan_key FROM prospects WHERE id = ${prospectId}`;
    if (!prospect) return fail(404, 'Prospect not found');

    /* ------- measurement only ------- */
    if (kind === 'measure') {
      const measure = payload.wingspan ? String(payload.wingspan).trim().slice(0, 20) : null;
      await sql`
        UPDATE prospects SET
          wingspan = ${measure},
          photo_updated_by = ${scout.scout_id},
          photo_updated_at = now()
        WHERE id = ${prospectId}`;
      return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify({ success: true, wingspan: measure }) };
    }

    /* ------- image upload ------- */
    const contentType = payload.contentType || 'image/jpeg';
    if (!ALLOWED_TYPES.includes(contentType)) return fail(400, 'Only JPEG, PNG, or WebP images');
    if (!payload.dataBase64) return fail(400, 'dataBase64 required');

    let buf;
    try { buf = Buffer.from(payload.dataBase64, 'base64'); }
    catch { return fail(400, 'Bad image data'); }
    if (!buf.length) return fail(400, 'Empty image');
    if (buf.length > MAX_BYTES) return fail(413, 'Image too large — try again, the page should be resizing before upload');

    const store = frameStore();
    const key = `p${prospectId}_${kind}_${Date.now()}`;
    await store.set(key, buf, { metadata: { contentType } });

    const oldKey = kind === 'headshot' ? prospect.headshot_key : prospect.wingspan_key;

    if (kind === 'headshot') {
      const measure = payload.wingspan ? String(payload.wingspan).trim().slice(0, 20) : undefined;
      await sql`
        UPDATE prospects SET
          headshot_key = ${key},
          photo_updated_by = ${scout.scout_id},
          photo_updated_at = now()
        WHERE id = ${prospectId}`;
    } else {
      await sql`
        UPDATE prospects SET
          wingspan_key = ${key},
          wingspan = COALESCE(${payload.wingspan ? String(payload.wingspan).trim().slice(0, 20) : null}, wingspan),
          photo_updated_by = ${scout.scout_id},
          photo_updated_at = now()
        WHERE id = ${prospectId}`;
    }

    /* Best-effort cleanup of the replaced blob. Failure is harmless:
       the row already points at the new key. */
    if (oldKey) { try { await store.delete(oldKey); } catch (e) { console.error('old blob cleanup failed:', e.message); } }

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({ success: true, key, url: '/.netlify/functions/frame?key=' + encodeURIComponent(key) })
    };
  } catch (err) {
    console.error('upload-prospect-photo error:', err);
    return fail(500, err.message);
  }
};
