/* =====================================================================
   production-leaders.js
   Every 1,000-yard receiver in 2026 at D2, D3 and NAIA. Pulled 2026-12-09
   from the national stat leaders:
     D2   ncaa.com/stats/football/d2/current/individual/455 (thru 12/05/26)
     D3   ncaa.com/stats/football/d3/current/individual/455 (thru 12/05/26)
     NAIA naiastats.prestosports.com 2026-27 players data (thru 12/05/26)
   Rows: [name, school, class, position, games, rec, yds, td]
   Used two ways: as watch list starter pools (one per level) and as a
   season line in the Production Market (admin -> loadProductionLeaders).
===================================================================== */
const SRC = {
  D2: 'https://www.ncaa.com/stats/football/d2/current/individual/455',
  D3: 'https://www.ncaa.com/stats/football/d3/current/individual/455',
  NAIA: 'https://naiastats.prestosports.com/sports/fball/2026-27/players?sort=wyds&pos=wr'
};
const DATE = '2026-12-05';

const D2 = [
  ['Kellen Reed','Grand Valley St.','Sr.','WR',13,93,1532,28],
  ['Dom Collins','Concord','So.','WR',11,78,1473,16],
  ['Christian Kretz','Texas A&M-Kingsville','Sr.','WR',11,80,1397,10],
  ['Malik Brown','UNC Pembroke','Jr.','WR',14,69,1328,15],
  ['Amir Alexander','Chowan','Jr.','WR',11,69,1229,10],
  ['Amari Colon-Brown','West Virginia Wesleyan','Jr.','WR',11,64,1177,15],
  ['DJ Page','Augustana (S.D.)','So.','WR',12,86,1158,3],
  ['Crew Myers','Missouri Western','So.','WR',11,75,1101,7],
  ['Darius Cyprian','Kentucky St.','Sr.','WR',12,71,1095,11],
  ['Dedrek Taylor-Akins','CSU Pueblo','Sr.','WR',14,65,1090,9],
  ['Deuce Roberson','Northeastern St.','Sr.','WR',11,75,1071,10],
  ['Marcellus Honeycutt Jr.','CSU Pueblo','Jr.','WR',13,55,1049,10],
  ['Kalen Lucas','MSU Moorhead','So.','WR',11,99,1047,8],
  ['Kyrie Tyson','Lincoln (Pa.)','Sr.','WR',10,78,1033,7],
  ['Trace Clarkson','West Texas A&M','Jr.','WR',11,76,1010,7],
  ['Izaiah Jean-Baptiste','Edward Waters','Sr.','WR',11,62,1005,11]
];
const D3 = [
  ['Sytyn Lasconia','Lewis & Clark','So.','WR',10,71,1551,15],
  ['Dom Esposito','Lake Forest','Sr.','WR',11,79,1522,19],
  ['Eli Aston','Mount St. Joseph','Jr.','WR',11,58,1400,18],
  ['Braiden Whitaker','Adrian','Jr.','WR',10,99,1324,17],
  ['Noah Cracraft','Simpson (Iowa)','Jr.','WR',10,72,1292,16],
  ['Riley Schwellenbach',"Saint John's (Minn.)",'Sr.','WR',12,87,1277,13],
  ['Karsen Denault','George Fox','So.','WR',10,63,1251,7],
  ['Hunter Hogan','Calvin','Jr.','WR',11,88,1237,16],
  ['Westin Bruce','Hendrix','Sr.','WR',10,62,1234,10],
  ['Cameron Brown','Dubuque','So.','WR',11,72,1180,12],
  ['Thomas Jacobs',"Saint John's (Minn.)",'Sr.','WR',12,81,1126,15],
  ['Brendan McCullough','Carnegie Mellon','Sr.','WR',11,98,1126,11],
  ['Deuce Martin','Howard Payne','So.','WR',9,54,1122,10],
  ['Tyson Resper','N.C. Wesleyan','Sr.','WR',10,78,1114,7],
  ['Tyler Dimond','Carleton','Sr.','WR',10,69,1112,8],
  ['Will Nazha','Illinois Wesleyan','Jr.','WR',11,80,1110,9],
  ['Aiden Bradshaw','Heidelberg','Jr.','WR',11,53,1054,10],
  ['Tyshawn Taylor','Utica','Sr.','WR',12,53,1031,6],
  ['Eric Stovall','East Texas Baptist','So.','WR',10,48,1016,12],
  ['Juju Fears','Wilkes','Sr.','WR',10,58,1010,9],
  ['Davonte Evans','Wis.-Stout','Sr.','WR',10,53,1009,10],
  ['Kali Freeman','Dubuque','Jr.','WR',11,75,1004,12],
  ['Matthew Kearns','Hamilton','Jr.','WR',9,74,1003,10],
  ['Mason Ashby','Mount Union','Jr.','WR',10,72,1002,9]
];
const NAIA = [
  ['Drew Sellon','Morningside (Iowa)','Sr.','WR',13,114,1551,20],
  ['Adrion Seals','Baker','Jr.','WR',11,81,1513,11],
  ['TJ Covington','Midland','Sr.','WR',12,77,1361,14],
  ['Kaden Harken','Dordt','Jr.','WR',12,72,1323,18],
  ['Max Gainey','Lindsey Wilson','So.','WR',13,72,1295,18],
  ['Jayden Johnson','Ottawa (Kan.)','Jr.','WR',11,97,1268,11],
  ['Moshe Richmond','Mount Marty','So.','TE',11,65,1160,14],
  ['Levi Torgerson','Montana Tech','Sr.','WR',13,110,1124,12],
  ['Blake Brumbaugh','Indiana Wesleyan','Sr.','WR',12,44,1107,13],
  ['Maddox Kihne','Dakota State','Sr.','WR',11,65,1093,12],
  ['Eli Nourse','Montana Western','Sr.','WR',9,71,1060,10],
  ['Ivan Huerta','Simpson (Calif.)','Fr.','WR',10,47,1056,10],
  ['Clayton Davis','Georgetown (Ky.)','Sr.','WR',9,57,1006,10],
  ['Coen Demack','Saint Xavier','Fr.','WR',11,83,1001,11]
];

/* Players Don added by hand. Kept separate so the national lists stay exact. */
const ADDS = {
  D3: [{ name: 'Davis Dare', school: 'Millsaps', conference: 'SAA', cls: 'Jr.', position: 'ATH', height: '5-10', weight: '170',
         note: 'Second team All-SAA offense in 2026. Tuscaloosa native (American Christian Academy).',
         internal: 'Added by Don. Not a 1,000-yard receiver; confirm position and 2026 numbers before showing a school.' }]
};

const POOLS_RAW = { D2, D3, NAIA };
const fmt = (n) => Number(n).toLocaleString('en-US');
const YEARS = { 'Fr.': 'Est. 3', 'So.': 'Est. 2', 'Jr.': 'Est. 1', 'Sr.': 'Check' };
const rank = (arr, yds) => 1 + arr.filter(x => x[6] > yds).length;

function seasonLine(r) {
  const [, , , , g, rec, yds, td] = r;
  return `2026 season: ${rec} rec, ${fmt(yds)} yds, ${td} TD in ${g} games (${(yds / rec).toFixed(1)} ypr, ${(yds / g).toFixed(1)} yds/g)`;
}
function watchRow(level) {
  return (r) => {
    const [name, school, cls, pos, g, rec, yds, td] = r;
    const internal = [
      `Class ${cls} in 2026.`,
      cls === 'Sr.' ? 'Senior: confirm he has a year left before pitching him.' : '',
      name === 'Westin Bruce' ? 'Reached out to Don himself; plans to enter the portal.' : '',
      'Get size.'
    ].filter(Boolean).join(' ');
    return {
      position: pos, name, school, conference: '', height: '', weight: '', yearsLeft: YEARS[cls] || '',
      note: `${fmt(yds)} receiving yards and ${td} TD on ${rec} catches in ${g} games in 2026. No. ${rank(POOLS_RAW[level], yds)} in ${level} in receiving yards.`,
      internal, status: 'review', level, pffUrl: null
    };
  };
}
function addRows(level) {
  return (ADDS[level] || []).map(a => ({ position: a.position, name: a.name, school: a.school, conference: a.conference || '',
    height: a.height || '', weight: a.weight || '', yearsLeft: YEARS[a.cls] || '', note: a.note, internal: a.internal,
    status: 'review', level, pffUrl: null }));
}

const POOLS = { D2, D3, NAIA };
const STARTERS = {
  'D2-WR-1000-2026':   { label: 'D2 1,000-yard receivers',   level: 'D2',   rows: D2.map(watchRow('D2')) },
  'D3-WR-1000-2026':   { label: 'D3 1,000-yard receivers',   level: 'D3',   rows: D3.map(watchRow('D3')).concat(addRows('D3')) },
  'NAIA-WR-1000-2026': { label: 'NAIA 1,000-yard receivers', level: 'NAIA', rows: NAIA.map(watchRow('NAIA')) }
};

/* Production Market rows: one season line per player, graded with the same
   formula as a box score, applied to his per-game averages. */
function marketRows() {
  const { _suggestGrade } = require('../import-boxscore');
  const out = [];
  for (const level of Object.keys(POOLS)) {
    for (const r of POOLS[level]) {
      const [name, school, cls, pos, g, rec, yds, td] = r;
      const m = { rcv: { no: rec / g, yds: yds / g, td: td / g, ypr: +(yds / rec).toFixed(1) } };
      out.push({ name, level, position: pos, class_year: cls, school, stat_line: seasonLine(r),
                 source_link: SRC[level], performance_date: DATE, grade: _suggestGrade(pos, m).grade });
    }
  }
  return out;
}

module.exports = { STARTERS, POOLS, marketRows, SRC, DATE };
