const { neon } = require('@neondatabase/serverless');
const { logoMap, schoolKey } = require('./lib/logos');
const { glance } = require('./lib/diagnosis');
const { mbtiType } = require('./lib/assessment-banks');
const sql = neon(process.env.DATABASE_URL);

/* Absolute URL base so the coach portal (different domain, no functions
   of its own) can render photos straight from this site's frame.js. */
function siteBase(event){
  const h = event.headers || {};
  const host = h['x-forwarded-host'] || h.host || 'inhomecollegescouts.com';
  const proto = h['x-forwarded-proto'] || 'https';
  return `${proto}://${host}`;
}
const frameUrl = (base, key) => key ? `${base}/.netlify/functions/frame?key=${encodeURIComponent(key)}` : null;

exports.handler = async (event) => {
  const qs = event.queryStringParameters || {};
  const scoutId = qs.scoutId;
  const reportId = parseInt(qs.id, 10) || null;
  const base = siteBase(event);
  try {
    /* columns added by later features; harmless if they already exist */
    try { await sql`ALTER TABLE prospects ADD COLUMN IF NOT EXISTS verifications JSONB NOT NULL DEFAULT '{}'::jsonb`; } catch (e) {}

    const rows = reportId
      ? await sql`
          SELECT r.id, r.prospect_name, r.position, r.position_label, r.archetype, r.class_year, r.school,
                 r.home_city, r.home_state, r.latitude, r.longitude,
                 r.height, r.weight, r.film_link, r.eval_camp,
                 r.scout_name, r.scout_id, r.scout_role, r.scout_region, r.date_evaluated,
                 (SELECT sc.played FROM scouts sc WHERE sc.scout_id = r.scout_id LIMIT 1) AS scout_played,
                 r.football_iq, r.narrative, r.has_headshot, r.recommendation_tier, r.inhome_score,
                 r.raw, r.track, r.film_grades, r.athletic_grades, r.athletic_raw,
                 r.production_grades, r.production_raw, r.gates, r.interview_data,
                 r.created_at, r.prospect_id,
                 p.headshot_key, p.wingspan_key, p.wingspan, p.verifications
          FROM reports r
          LEFT JOIN prospects p ON p.id = r.prospect_id
          WHERE r.id = ${reportId}
          LIMIT 1`
      : scoutId
      ? await sql`
          SELECT r.id, r.prospect_name, r.position, r.position_label, r.archetype, r.class_year, r.school,
                 r.home_city, r.home_state, r.latitude, r.longitude,
                 r.height, r.weight, r.film_link, r.eval_camp,
                 r.scout_name, r.scout_id, r.scout_role, r.scout_region, r.date_evaluated,
                 (SELECT sc.played FROM scouts sc WHERE sc.scout_id = r.scout_id LIMIT 1) AS scout_played,
                 r.football_iq, r.narrative, r.has_headshot, r.recommendation_tier, r.inhome_score,
                 r.raw, r.track, r.film_grades, r.athletic_grades, r.athletic_raw,
                 r.production_grades, r.production_raw, r.gates, r.interview_data,
                 r.created_at, r.prospect_id,
                 p.headshot_key, p.wingspan_key, p.wingspan, p.verifications
          FROM reports r
          LEFT JOIN prospects p ON p.id = r.prospect_id
          WHERE r.scout_id = ${scoutId}
          ORDER BY r.created_at DESC
          LIMIT 500`
      : await sql`
          SELECT r.id, r.prospect_name, r.position, r.position_label, r.archetype, r.class_year, r.school,
                 r.home_city, r.home_state, r.latitude, r.longitude,
                 r.height, r.weight, r.film_link, r.eval_camp,
                 r.scout_name, r.scout_id, r.scout_role, r.scout_region, r.date_evaluated,
                 (SELECT sc.played FROM scouts sc WHERE sc.scout_id = r.scout_id LIMIT 1) AS scout_played,
                 r.football_iq, r.narrative, r.has_headshot, r.recommendation_tier, r.inhome_score,
                 r.raw, r.track, r.film_grades, r.athletic_grades, r.athletic_raw,
                 r.production_grades, r.production_raw, r.gates, r.interview_data,
                 r.created_at, r.prospect_id,
                 p.headshot_key, p.wingspan_key, p.wingspan, p.verifications
          FROM reports r
          LEFT JOIN prospects p ON p.id = r.prospect_id
          ORDER BY r.created_at DESC
          LIMIT 500`;

    const logos = await logoMap(sql, base);
    const reports = rows.map(r => {
      const raw = r.raw || {};
      return {
        logoUrl: logos[schoolKey(r.school)] || null,
        id: r.id,
        prospect: r.prospect_name,
        position: r.position,
        positionLabel: r.position_label,
        archetype: r.archetype,
        classYear: r.class_year,
        school: r.school,
        homeCity: r.home_city,
        homeState: r.home_state,
        lat: r.latitude,
        lng: r.longitude,
        latitude: r.latitude,
        longitude: r.longitude,
        height: r.height,
        weight: r.weight,
        filmLink: r.film_link,
        evalCamp: r.eval_camp,
        scoutName: r.scout_name,
        scoutPlayed: r.scout_played || null,
        scoutId: r.scout_id,
        scoutRole: r.scout_role,
        scoutRegion: r.scout_region,
        dateEvaluated: r.date_evaluated,
        createdAt: r.created_at,
        footballIQ: r.football_iq,
        narrative: r.narrative,
        prospectId: r.prospect_id,
        headshotKey: r.headshot_key || null,
        wingspanKey: r.wingspan_key || null,
        wingspan: r.wingspan || null,
        verifications: r.verifications || {},
        /* Prospect-level photo is canonical. Legacy report-time headshot
           (key headshot_<reportId>) still resolves for older reports. */
        headshotUrl: r.headshot_key ? frameUrl(base, r.headshot_key)
                   : (r.has_headshot ? frameUrl(base, 'headshot_' + r.id) : null),
        wingspanUrl: frameUrl(base, r.wingspan_key),
        hasHeadshot: !!(r.headshot_key || r.has_headshot),
        recommendationTier: r.recommendation_tier,
        inhomeScore: r.inhome_score,
        raw: {
          traitGrades:      raw.traitGrades      || r.film_grades       || {},
          athleticGrades:   raw.athleticGrades   || r.athletic_grades   || {},
          athleticRaw:      raw.athleticRaw      || r.athletic_raw      || {},
          productionGrades: raw.productionGrades || r.production_grades || {},
          productionRaw:    raw.productionRaw    || r.production_raw    || {},
          gates:            raw.gates            || r.gates             || {},
          interview:        raw.interview        || r.interview_data    || {},
          track:            raw.track            || r.track             || null,
          prompts:          raw.prompts          || {},
          /* A rep with hasClip has a real playable video stored under
             clip_<repId> via save-frames.js; the portal plays it directly
             instead of falling back to a Hudl deep link. */
          eisReps: (raw.eisReps || []).map(rep => ({
            ...rep,
            clipUrl: rep.hasClip ? frameUrl(base, 'clip_' + rep.id) : null
          })),
          recommendedPrograms: raw.recommendedPrograms || []
        }
      };
    });

    /* Multiple scouts on one prospect: every report carries the full set
       of evaluations so the portal can show them side by side and a
       consensus (average) score. Built from the rows returned here; for a
       single-report fetch we look the siblings up. */
    let siblings = reports;
    if (reportId && reports.length && reports[0].prospectId) {
      const sib = await sql`
        SELECT r.id, r.scout_name, r.scout_id, r.scout_role, r.inhome_score, r.recommendation_tier, r.archetype,
               r.date_evaluated, r.created_at, r.football_iq, r.narrative
        FROM reports r WHERE r.prospect_id = ${reports[0].prospectId}`;
      siblings = sib.map(x => ({ id: x.id, prospectId: reports[0].prospectId, scoutName: x.scout_name, scoutId: x.scout_id, scoutRole: x.scout_role,
        inhomeScore: x.inhome_score, recommendationTier: x.recommendation_tier, archetype: x.archetype, dateEvaluated: x.date_evaluated, createdAt: x.created_at, footballIQ: x.football_iq, narrative: x.narrative }));
    }
    /* completed athlete assessments, so a coach sees the interview and the
       IQ result on the same page as the film evaluation */
    const pids = [...new Set(reports.map(r => r.prospectId).filter(Boolean))];
    const assess = {};
    if (pids.length) {
      try {
        const pidCsv = pids.join(',');
        const rows = await sql`SELECT prospect_id, kind, score_pct, score_detail, answers, to_char(completed_at,'YYYY-MM-DD') AS completed_day
                               FROM assessments WHERE status = 'complete' AND prospect_id = ANY(string_to_array(${pidCsv}, ',')::int[])`;
        rows.forEach(x => { (assess[x.prospect_id] = assess[x.prospect_id] || []).push({
          glance: (() => { try { return glance(x.answers || {}, mbtiType(x.answers || {}), x.score_pct != null ? Math.round(Number(x.score_pct)) : null); } catch (e) { return null; } })(),
          kind: x.kind, pct: x.score_pct != null ? Number(x.score_pct) : null,
          correct: x.score_detail ? x.score_detail.correct : null, total: x.score_detail ? x.score_detail.total : null,
          diagnosis: x.score_detail ? (x.score_detail.diagnosis || null) : null, mbti: x.score_detail ? (x.score_detail.mbti || null) : null,
          completed: x.completed_day, answers: x.answers || {} }); });
      } catch (e) { /* table may not exist yet */ }
    }
    reports.forEach(rep2 => { rep2.assessments = rep2.prospectId ? (assess[rep2.prospectId] || []) : []; });

    /* Programs an admin pointed a player at (prospect_recs) ride along with
       every report on that player, so they show on that program's Scout
       Recommended tab exactly like a recommendation made on the report form. */
    try {
      const rpids = [...new Set(reports.map(r => r.prospectId).filter(Boolean))];
      if (rpids.length) {
        const recRows = await sql`SELECT prospect_id, program, conference, fit FROM prospect_recs
                                  WHERE prospect_id = ANY(string_to_array(${rpids.join(',')}, ',')::int[])`;
        const norm = (x) => String(x || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        reports.forEach(rep => {
          const have = new Set((rep.raw.recommendedPrograms || []).map(x => norm(x && x.program)));
          recRows.filter(x => Number(x.prospect_id) === Number(rep.prospectId) && !have.has(norm(x.program))).forEach(x => {
            rep.raw.recommendedPrograms.push({ program: x.program, conference: x.conference || '', state: '', espnId: null, fit: x.fit || null });
          });
        });
      }
    } catch (e) { /* table not created yet: nothing recommended by hand */ }

    const byProspect = {};
    siblings.forEach(x => { if (x.prospectId) (byProspect[x.prospectId] = byProspect[x.prospectId] || []).push(x); });
    reports.forEach(rep => {
      const group = rep.prospectId ? (byProspect[rep.prospectId] || []) : [];
      const evals = group.map(x => ({
        reportId: x.id, scoutName: x.scoutName, scoutId: x.scoutId, scoutRole: x.scoutRole || null,
        score: x.inhomeScore != null ? Number(x.inhomeScore) : null, tier: x.recommendationTier || null,
        archetype: x.archetype || null, footballIQ: x.footballIQ != null ? Number(x.footballIQ) : null,
        dateEvaluated: x.dateEvaluated || null, createdAt: x.createdAt || null,
        narrative: x.narrative || null, isThis: x.id === rep.id
      })).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      const scores = evals.map(e => e.score).filter(v => v != null);
      rep.consensus = {
        count: evals.length,
        avgScore: scores.length ? +(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : null,
        spread: scores.length > 1 ? +(Math.max(...scores) - Math.min(...scores)).toFixed(1) : 0,
        evaluations: evals
      };
    });

    /* Players a program was pointed at (prospect_recs) who have no scouting
       report yet. Some schools only want the Football IQ and the personality
       read, so they come through as assessment-only entries (unscouted:true).
       The portal lists them apart from scored reports. Written answers are
       left out: a coach gets the score, the categories and the at-a-glance
       read, not the athlete's own words, until a scout has evaluated him. */
    let stubs = [];
    if (!reportId && !scoutId) {
      try {
        const sr = await sql`
          SELECT p.id, p.name, p.position, p.class_year, p.school, p.home_city, p.home_state, p.height, p.weight,
                 p.film_link, p.headshot_key, p.wingspan_key
          FROM prospects p
          WHERE EXISTS (SELECT 1 FROM prospect_recs pr WHERE pr.prospect_id = p.id)
            AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.prospect_id = p.id)`;
        if (sr.length) {
          const ids = sr.map(x => x.id).join(',');
          const recs = await sql`SELECT prospect_id, program, conference, fit FROM prospect_recs
                                 WHERE prospect_id = ANY(string_to_array(${ids}, ',')::int[])`;
          const ass = await sql`SELECT prospect_id, kind, score_pct, score_detail, answers, to_char(completed_at,'YYYY-MM-DD') AS completed_day
                                FROM assessments WHERE status = 'complete' AND prospect_id = ANY(string_to_array(${ids}, ',')::int[])`;
          stubs = sr.map(x => ({
            logoUrl: logos[schoolKey(x.school)] || null,
            id: 'p' + x.id, unscouted: true, prospectId: x.id, prospect: x.name, position: x.position || null,
            classYear: x.class_year, school: x.school, homeCity: x.home_city, homeState: x.home_state,
            height: x.height, weight: x.weight, filmLink: x.film_link,
            headshotUrl: x.headshot_key ? frameUrl(base, x.headshot_key) : null, wingspanUrl: frameUrl(base, x.wingspan_key),
            hasHeadshot: !!x.headshot_key, verifications: {}, consensus: { count: 0, evaluations: [] },
            raw: { traitGrades: {}, athleticGrades: {}, athleticRaw: {}, productionGrades: {}, productionRaw: {}, gates: {}, interview: {}, track: null, prompts: {}, eisReps: [],
                   recommendedPrograms: recs.filter(r => Number(r.prospect_id) === Number(x.id)).map(r => ({ program: r.program, conference: r.conference || '', state: '', espnId: null, fit: r.fit || null })) },
            assessments: ass.filter(a => Number(a.prospect_id) === Number(x.id)).map(a => {
              const pct = a.score_pct != null ? Number(a.score_pct) : null;
              const d = a.score_detail || {};
              return { kind: a.kind, pct, correct: d.correct != null ? d.correct : null, total: d.total != null ? d.total : null,
                       diagnosis: d.diagnosis ? { categories: d.diagnosis.categories || [], summary: d.diagnosis.summary || '', profile: '', note: d.diagnosis.note || '' } : null,
                       mbti: null, completed: a.completed_day, answers: {},
                       glance: (() => { try { return glance(a.answers || {}, mbtiType(a.answers || {}), pct != null ? Math.round(pct) : null); } catch (e) { return null; } })() };
            })
          }));
        }
      } catch (e) { /* prospect_recs not created yet */ }
    }

    return {
      statusCode: 200,
           headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },      body: JSON.stringify(reports.concat(stubs))
    };
  } catch (err) {
    console.error('list-reports error:', err);
    return {
      statusCode: 500,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },      body: JSON.stringify({ error: err.message })
    };
  }
};
