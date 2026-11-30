/* =====================================================================
   lib/maxpreps-teams.js
   The MaxPreps team IDs for every portal code that has public stats.
   teamId is the school's; sportSeasonId is unique per sport + season.
   The portal code is what the coach signs in with. Adding a new school
   means adding its entries here; the stats function reads from this map.
===================================================================== */
const TEAMS = {
  // Tuscaloosa Academy
  'KNIGHTS26':     { teamId: '75a92b7c-48ae-4645-85d1-6d1d09981413', sportSeasonId: '2286cd80-c46d-4739-8dd1-92a67ca8daa7', sport: 'Football',          page: 'https://www.maxpreps.com/al/tuscaloosa/tuscaloosa-academy-knights/football/stats/' },
  'KNIGHTS26-MBB': { teamId: '75a92b7c-48ae-4645-85d1-6d1d09981413', sportSeasonId: 'a5dadf08-21fb-4889-bd84-1d0c6816e29a', sport: 'Boys Basketball',   page: 'https://www.maxpreps.com/al/tuscaloosa/tuscaloosa-academy-knights/basketball/stats/' },
  'KNIGHTS26-WBB': { teamId: '75a92b7c-48ae-4645-85d1-6d1d09981413', sportSeasonId: 'e3e91f97-0b3e-4627-9b25-52d957e3aad5', sport: 'Girls Basketball',  page: 'https://www.maxpreps.com/al/tuscaloosa/tuscaloosa-academy-knights/basketball/girls/stats/' },
  'KNIGHTS26-BSB': { teamId: '75a92b7c-48ae-4645-85d1-6d1d09981413', sportSeasonId: '0e872276-ae3c-4868-8b66-cb53e9727cfb', sport: 'Baseball',          page: 'https://www.maxpreps.com/al/tuscaloosa/tuscaloosa-academy-knights/baseball/stats/' },
  'KNIGHTS26-SB':  { teamId: '75a92b7c-48ae-4645-85d1-6d1d09981413', sportSeasonId: 'a6ccb887-0c63-4341-99f6-bb65454b4b99', sport: 'Softball',          page: 'https://www.maxpreps.com/al/tuscaloosa/tuscaloosa-academy-knights/softball/stats/' },
  'KNIGHTS26-VB':  { teamId: '75a92b7c-48ae-4645-85d1-6d1d09981413', sportSeasonId: '9f2e0dd1-c299-4f3e-8e0e-744d108b6db7', sport: 'Volleyball',        page: 'https://www.maxpreps.com/al/tuscaloosa/tuscaloosa-academy-knights/volleyball/stats/' },
};

function teamFor(code) {
  if (!code) return null;
  return TEAMS[String(code).toUpperCase()] || null;
}

module.exports = { TEAMS, teamFor };
