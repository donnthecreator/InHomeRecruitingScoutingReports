/* =====================================================================
   team-stats.js
   GET /.netlify/functions/team-stats?code=KNIGHTS26

   The Stats tab on a high school portal. Pulls two MaxPreps APIs for the
   team mapped to this code: team-season-stats (totals grouped by Offense
   / Defense / etc. with national averages) and team-leaderboard-leaders
   (every athlete who makes a state or national leaderboard, with his
   state rank). Returns a single, portal-ready payload.

   No auth needed on the MaxPreps side; those endpoints power the public
   stats page. We cache each team's answer in-process for 30 minutes so a
   portal refresh does not thrash their origin.

   ENV: none required.
===================================================================== */
const { teamFor } = require('./lib/maxpreps-teams');

const HEADERS = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };
const API = 'https://production.api.maxpreps.com/gatewayweb/react';
const CACHE = new Map();
const TTL_MS = 30 * 60 * 1000;

const fail = (code, msg) => ({ statusCode: code, headers: HEADERS, body: JSON.stringify({ error: msg }) });

/* The leaderboard API groups the school's athletes together; each athlete
   row carries one stat and its state (or national) rank. Collapse that
   into one row per athlete with every stat he is ranked in. */
function foldLeaders(rows) {
  const byAthlete = new Map();
  for (const r of rows || []) {
    const id = r.athleteId || (r.athleteFirstName + ' ' + r.athleteLastName);
    const bucket = byAthlete.get(id) || {
      athleteId: r.athleteId,
      name: ((r.athleteFirstName || '') + ' ' + (r.athleteLastName || '')).trim(),
      positions: r.athletePositions || [],
      classYear: r.athleteClassYear || null,
      photoUrl: r.athletePhotoUrl || '',
      url: r.athleteStatsUrl || '',
      stats: [],
    };
    bucket.stats.push({
      name: r.statName,
      header: r.statHeader,
      value: r.statValue,
      rank: r.currentRank,
      context: r.contextName,          // "Alabama", "National", etc.
      contextType: r.contextType,
      positionRanked: r.positionRanked,
      gradeRanked: r.gradeRanked,
      leaderboardUrl: r.leaderboardCanonicalUrl || '',
    });
    byAthlete.set(id, bucket);
  }
  return [...byAthlete.values()];
}

exports.handler = async (event) => {
  const code = String((event.queryStringParameters || {}).code || '').trim().toUpperCase();
  if (!code) return fail(400, 'code required');
  const team = teamFor(code);
  if (!team) return { statusCode: 200, headers: HEADERS, body: JSON.stringify({ code, hasStats: false, message: 'No MaxPreps stats mapping for this code' }) };

  const skipCache = (event.queryStringParameters || {}).nocache === '1';
  const cached = CACHE.get(code);
  if (!skipCache && cached && Date.now() - cached.at < TTL_MS) {
    return { statusCode: 200, headers: HEADERS, body: JSON.stringify(cached.data) };
  }

  const qs = `teamId=${team.teamId}&sportSeasonId=${team.sportSeasonId}`;
  /* MaxPreps returns an empty body to an unknown user agent, so send a
     browser-shaped one plus the referer their frontend uses. The response
     is still their public data; this is just what their CDN wants to see. */
  const init = { headers: {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Origin': 'https://www.maxpreps.com',
    'Referer': team.page,
  } };
  try {
    const [statsR, leadersR] = await Promise.all([
      fetch(`${API}/team-season-stats/rollup/v1?${qs}`, init),
      fetch(`${API}/team-leaderboard-leaders/v2?${qs}`, init),
    ]);
    const parse = async (r) => { const t = await r.text(); if (!t) return { _empty: true, _status: r.status }; try { return JSON.parse(t); } catch { return { _unparseable: t.slice(0, 200), _status: r.status }; } };
    const [statsJ, leadersJ] = await Promise.all([parse(statsR), parse(leadersR)]);
    /* MaxPreps returns status 400 with "No data was found for this request."
       on sports it has not aggregated team totals for (volleyball, for
       instance); not a failure, just no team-stats data for that sport. */
    const statsEmpty = !statsJ || statsJ._empty || statsJ._unparseable || !statsJ.data;
    const leadersEmpty = !leadersJ || leadersJ._empty || leadersJ._unparseable || !leadersJ.data;
    if (statsEmpty && leadersEmpty) return fail(502, `MaxPreps returned no data (stats ${statsR.status}, leaders ${leadersR.status})`);

    /* Both APIs wrap the real payload in a {status, data} envelope; a 200
       status with no data means the team has not reported stats yet. */
    const stats = (statsJ && statsJ.data) || null;
    const leadersData = (leadersJ && leadersJ.data) || null;

    const data = {
      code,
      sport: team.sport,
      sourceUrl: team.page,
      hasStats: !!((stats && stats.groups && stats.groups.length) || (leadersData && leadersData.athletes && leadersData.athletes.length)),
      groups: stats && stats.groups ? stats.groups : [],
      leaders: leadersData ? foldLeaders(leadersData.athletes) : [],
      diagnostics: { statsStatus: statsR.status, leadersStatus: leadersR.status, statsMsg: statsJ && statsJ.message, leadersMsg: leadersJ && leadersJ.message },
      updated: new Date().toISOString(),
    };

    CACHE.set(code, { at: Date.now(), data });
    return { statusCode: 200, headers: HEADERS, body: JSON.stringify(data) };
  } catch (err) {
    console.error('team-stats error:', err);
    return fail(502, 'Could not reach MaxPreps: ' + err.message);
  }
};
