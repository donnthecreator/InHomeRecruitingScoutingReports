/* =====================================================================
   watchlist-starters.js
   Generic player pools an admin can drop onto a program's watch list.
   This repo is public: never name a program or what it needs in here.

   Row: [pos, name, school, conference, height, weight, years left,
         note the school sees, note only InHome sees]
   Every row loads as 'review', hidden from the school. Checked
   2026-12-09 against depth charts, conference releases and PFF's public
   grade pages. Years left is an estimate from listed class under the
   five-year rule. PFF figures stay in the internal note.
===================================================================== */
const G6 = [
  ['LT','Jacob Anderson','Oregon State','Pac-12','6-6','300','Est. 1','Starting left tackle.','PFF 80.2 (23rd of 654 tackles), but only 414 snaps. Find out why he missed time.'],
  ['LT','Giakoby Hills','Temple','American','6-5','290','Est. 2','Redshirt sophomore left tackle.','PFF 81.2 (17th of 654), but only 298 snaps. Find out why.'],
  ['LT','D.J. Geth','Liberty','Conference USA','6-3','295','Est. 1','First team All-CUSA. Previously at North Carolina.','PFF 73.5 (60th of 654), 729 snaps. Short for an SEC left tackle; get arm length.'],
  ['LT','Xavier Allen','Memphis','American','6-5','299','Est. 1','Starting left tackle.','PFF 72.2 (81st of 654), 636 snaps. Listed a senior; confirm eligibility.'],
  ['LT','King Large','Missouri State','Conference USA','6-4','316','Est. 2','Honorable mention All-CUSA.','PFF 70.4 (114th of 654), 757 snaps.'],
  ['LT','Reese Osei-Wusu','South Alabama','Sun Belt','6-4','310','Est. 1','Starting left tackle.','PFF 68.6 (145th of 654), 868 snaps.'],
  ['LT','Hayden Christman','Louisiana Tech','Sun Belt','6-6','331','Est. 1','First team All-Sun Belt. 13 starts at left tackle.','PFF 68.4 (150th of 654), 826 snaps.'],
  ['LT','Peyton Farmer','Rice','American','6-6','300','Est. 1','Left tackle.','PFF 66.1 (203rd of 654), 342 snaps.'],
  ['LT','Tyler Ethridge','Boise State','Pac-12','6-3','305','Est. 1','Honorable mention All-Pac-12. Left tackle for the league champion.','PFF 65.0 (227th of 654), 909 snaps. Listed a senior; confirm eligibility. Short.'],
  ['LT','Manasse Itete','Arkansas State','Sun Belt','6-5','308','Est. 2','Starting left tackle.','PFF 62.6 (296th of 654), 663 snaps.'],
  ['LT','Ashton Tripp','Washington State','Pac-12','6-7','307','Est. 1','Honorable mention All-Pac-12 at left tackle.','PFF 62.2 (310th of 654), 673 snaps.'],
  ['LT','Johnny Williams IV','North Texas','American','6-7','329','Est. 1','First team all-conference (American). Previously at Missouri and West Virginia.','PFF 62.0 (316th of 654), 920 snaps. Honors run ahead of the grade.'],
  ['LT','Reese Tripp','Middle Tennessee','Conference USA','6-7','353','Est. 1','Second team All-CUSA.','PFF 62.0 (316th of 654), 770 snaps. Biggest tackle here; check conditioning.'],
  ['LT','Myles Joseph','Sam Houston','Conference USA','6-4','315','Est. 4','CUSA All-Freshman. Started the first 10 games at left tackle as a true freshman.','PFF 63.1 (284th of 654), 614 snaps as a true freshman. Missed the last two games hurt; check the injury.'],
  ['LT',"J'Ven Williams",'Charlotte','American','6-5','325','Est. 1','Starting left tackle.','PFF 59.3 (383rd of 654), 719 snaps.'],
  ['LT','Gabriel Arena','Buffalo','MAC','6-4','292','Est. 1','Starting left tackle.','PFF 59.3 (383rd of 654), 876 snaps. Light.'],
  ['LT','Dominic Steward','Tulane','American','6-5','280','Est. 2','Redshirt sophomore left tackle.','PFF 58.9 (395th of 654), 512 snaps. Light.'],
  ['LT','Brayden Walton','Fresno State','Pac-12','6-8','325','Est. 3','Honorable mention All-Pac-12 as a sophomore.','PFF 55.1 (485th of 654), 637 snaps. A size and years-left projection.'],
  ['LT','Anthony Caccese','Delaware','Conference USA','6-6','305','Est. 1','Starting left tackle.','PFF 72.2 (81st of 654), 819 snaps. PFF had his pass blocking 10th among tackles in late October. One of the best here.'],
  ['LT','Ross Liegel','Northern Illinois','Mountain West','6-6','278','Est. 2','Returning starter at left tackle.','PFF 62.9 (288th of 654), 714 snaps. Light.'],

  ['S','Jayon Harvey','James Madison','Sun Belt','5-11','200','Est. 2','Second team All-Sun Belt.','PFF 89.7 (11th of 771 safeties), 434 snaps.'],
  ['S','Lucas Struck','Old Dominion','Sun Belt','6-0','200','Est. 1','Honorable mention All-Sun Belt.','PFF 87.6 (19th of 771), 618 snaps.'],
  ['S','Austin Brawley','New Mexico','Mountain West','5-10','180','Est. 1','Starting free safety for the league champion.','PFF 86.7 (23rd of 771), 705 snaps. Listed a senior; confirm eligibility. Small.'],
  ['S','Jo Pierce','UAB','American','6-2','210','Est. 3','First team all-conference (American) as a redshirt freshman. Montgomery, Ala.','PFF 84.5 (32nd of 771), 745 snaps. Best mix of size, grade and years left here.'],
  ['S','Kal-El Pascal','Bowling Green','MAC','6-0','190','Est. 2','First team All-MAC as a junior.','PFF 83.5 (38th of 771), 756 snaps.'],
  ['S','Isaiah Green','San Diego State','Pac-12','6-1','180','Est. 1','13 games, 55 tackles, 2 INT. Previously at Portland State.','PFF 82.3 (49th of 771), 504 snaps.'],
  ['S','Shamir Sterlin','FIU','Conference USA','6-2','215','Est. 2','Redshirt sophomore free safety.','PFF 81.4 (59th of 771), but only 340 snaps.'],
  ['S','Taylen Eady','North Dakota State','Mountain West','6-0','205','Est. 2','Redshirt sophomore strong safety.','PFF 76.2 (141st of 771), 537 snaps.'],
  ['S','Travis Anderson','Boise State','Pac-12','5-11','192','Est. 2','First team All-Pac-12 as a redshirt sophomore.','PFF 72.4 (244th of 771), 718 snaps.'],
  ['S','Dylan Smith','Memphis','American','6-0','185','Est. 1','Second team all-conference (American). Previously at Oklahoma State.','PFF 71.3 (279th of 771), 784 snaps.'],
  ['S','Ronnell Davis','Buffalo','MAC','6-0','200','Est. 2','Third team All-MAC as a redshirt sophomore.','PFF 71.3 (279th of 771), 699 snaps.'],
  ['S','Jaylen Thomas','Washington State','Pac-12','6-0','190','Est. 2','First team All-Pac-12 at safety and punt returner.','PFF 67.0 (424th of 771), 685 snaps. Honors run ahead of the grade.'],
  ['S','Collin Gill','Charlotte','American','6-0','205','Est. 1','Second team all-conference (American).','PFF 66.2 (452nd of 771), 754 snaps.'],
  ['S','George Mullins','Delaware','Conference USA','6-3','190','Est. 3','First team All-CUSA as a redshirt freshman.','PFF 75.2 (173rd of 771), 500 snaps. Length plus years left.'],
  ['S',"Dy'Lon Womack",'Charlotte','American','6-0','185','Est. 3','Starting free safety as a sophomore.','PFF 70.0 (322nd of 771), 774 snaps.'],
  ['S','Brevin Hamblin','Utah State','Pac-12','6-5','205','Est. 1','First team All-Pac-12.','PFF 75.4 (168th of 771), 745 snaps. Rare height. Listed a senior; confirm eligibility.'],
  ['S','Justin Taylor','Central Michigan','MAC','6-0','195','Est. 1','Second team All-MAC.','PFF 79.5 (85th of 771), 601 snaps.'],
  ['S','DJ Walker','Ohio','MAC','6-1','195','Est. 1','Third team All-MAC.','PFF 56.0 (689th of 771), 687 snaps. Honors run ahead of the grade.'],
  ['S','Kyon Conyers','Northern Illinois','Mountain West','5-11','195','Est. 2','12 games, 71 tackles, 2.5 TFL, pick six. Previously at Long Island.','PFF 56.3 (684th of 771), 745 snaps. Tackle numbers run ahead of the grade.'],
  ['S','Jones Thomas','Wyoming','Mountain West','6-2','205','Est. 1','Honorable mention All-Mountain West. 70 tackles, 2 INT, 10 pass breakups.','PFF 77.3 (116th of 771), 834 snaps.']
];
/* PFF player pages, copied from PFF's own team and position pages. */
const PFF = {
  "Jacob Anderson": 'jacob-anderson/176391',
  "Giakoby Hills": 'giakoby-hills/190662',
  "D.J. Geth": 'dj-geth/170103',
  "Xavier Allen": 'xavier-allen/171945',
  "King Large": 'king-large/189551',
  "Reese Osei-Wusu": 'reese-osei-wusu/178975',
  "Hayden Christman": 'hayden-christman/170453',
  "Peyton Farmer": 'peyton-farmer/173237',
  "Tyler Ethridge": 'tyler-ethridge/215430',
  "Manasse Itete": 'manasse-itete/190570',
  "Ashton Tripp": 'ashton-tripp/176695',
  "Johnny Williams IV": 'johnny-williams/173193',
  "Reese Tripp": 'reese-tripp/173423',
  "Myles Joseph": 'myles-joseph/218814',
  "J'Ven Williams": 'jven-williams/170305',
  "Gabriel Arena": 'gabriel-arena/174774',
  "Dominic Steward": 'dominic-steward/183433',
  "Brayden Walton": 'brayden-walton/198457',
  "Anthony Caccese": 'anthony-caccese/173606',
  "Ross Liegel": 'ross-liegel/188421',
  "Jayon Harvey": 'jayon-harvey/217889',
  "Lucas Struck": 'lucas-struck/199063',
  "Austin Brawley": 'austin-brawley/164120',
  "Jo Pierce": 'jotavion-pierce/204193',
  "Kal-El Pascal": 'kal-el-pascal/184151',
  "Isaiah Green": 'isaiah-green/176828',
  "Shamir Sterlin": 'shamir-sterlin/183933',
  "Taylen Eady": 'taylen-eady/191985',
  "Travis Anderson": 'travis-anderson/184226',
  "Dylan Smith": 'dylan-smith/174309',
  "Ronnell Davis": 'ronnell-davis/188141',
  "Jaylen Thomas": 'jaylen-thomas/188849',
  "Collin Gill": 'collin-gill/176591',
  "George Mullins": 'george-mullins/198810',
  "Dy'Lon Womack": 'dylon-womack/198257',
  "Brevin Hamblin": 'brevin-hamblin/173004',
  "Justin Taylor": 'justin-taylor/175532',
  "DJ Walker": 'dj-walker/171364',
  "Kyon Conyers": 'kyon-conyers/192406',
  "Jones Thomas": 'jones-thomas/174829'
};
const row = level => ([position, name, school, conference, height, weight, yearsLeft, note, internal]) =>
  ({ position, name, school, conference, height, weight, yearsLeft, note, internal, status: 'review', level,
     pffUrl: PFF[name] ? 'https://www.pff.com/ncaa/players/' + PFF[name] : null });

/* D2 and NAIA pools. Built 2026-12-09 from the 2026 all-conference releases
   (LSC, PSAC East and West, RMAC, MIAA, NSIC, KCAC, Frontier) and the D2CCA
   All-Super Region teams. PFF does not grade these levels, so there are no
   links or grades. Years left uses listed class: Fr 4, R-Fr and So 3,
   R-So and Jr 2, R-Jr 1. Most releases list "OL" or "DB" without saying
   tackle or safety; those rows say so in the internal note. */
const T = 'Listed OT.', OLX = 'Listed OL, not tackle. Confirm he plays left tackle on film.', DBX = 'Listed DB, not safety. Confirm he plays safety on film.';
const SZ = 'Get size.';

/* Height rule from Don (2026-12-09): a lineman listed only as OL counts as a
   likely tackle at 6-3 or taller. Shorter OL are flagged as likely interior. */
const inches = h => { const m = /^(\d+)-(\d+)$/.exec(h || ''); return m ? (+m[1]) * 12 + (+m[2]) : null; };
const fixOL = r => {
  if (r[0] !== 'LT' || !String(r[8]).startsWith(OLX)) return r;
  const n = inches(r[4]);
  if (n === null) return r;
  const rest = String(r[8]).slice(OLX.length).trim();
  const lead = n >= 75
    ? 'Listed OL at ' + r[4] + ', so likely tackle. Confirm left tackle on film.'
    : 'Listed OL at ' + r[4] + ', under 6-3, so likely guard or center. Probably remove.';
  return r.slice(0, 8).concat([(lead + ' ' + rest).trim()]);
};
const D2 = [
  ['LT','Ishmael Dobson','Kutztown','PSAC','6-7','310','Est. 2','First team All-PSAC East at offensive tackle.', T + ' Kutztown went 12-1.'],
  ['LT','Fynn McDonald','East Stroudsburg','PSAC','6-8','325','Est. 2','First team All-PSAC East at offensive tackle.', T + ' Biggest frame in this pool.'],
  ['LT','Varrius Farrell','Slippery Rock','PSAC','6-3','290','Est. 3','First team All-PSAC West at offensive tackle as a sophomore.', 'Listed OT. 2026 roster says 6-3, 290; the 2025 roster had 6-2, 315. Slippery Rock reached the national semifinals.'],
  ['LT','Cole Kozlowski','West Chester','PSAC','6-3','290','Est. 1','Second team All-PSAC East at offensive tackle. Started all 11 games at right tackle; West Chester allowed nine sacks, none from his side.', 'Listed OT. Played right tackle in 2026. R-Jr.; confirm eligibility.'],
  ['LT','Lance Becoats Jr.','Lock Haven','PSAC','6-7','310','Est. 1','Second team All-PSAC West at offensive tackle.', T + ' R-Jr.; confirm eligibility.'],
  ['LT','Isaiah Mworia','Angelo State','Lone Star','6-4','301','Est. 1','First team All-Lone Star at offensive tackle.', T + ' Roster lists R-Jr.; confirm eligibility.'],
  ['LT','Miguel Carrizales','Texas A&M-Kingsville','Lone Star','6-3','279','Est. 2','Second team All-Lone Star at offensive tackle.', T + ' Short and light for an SEC tackle.'],
  ['LT','Kameron Splonski','Western Oregon','Lone Star','6-7','345','Est. 2','Second team All-Lone Star at offensive tackle.', T + ' School site lists him at both 6-7, 345 and 6-3, 280. Confirm.'],
  ['LT','Jordan Reasonover','Midwestern State','Lone Star','6-5','295','Est. 3','Honorable mention All-Lone Star at offensive tackle as a redshirt freshman.', T],
  ['LT','Deivi Martinez','UT Permian Basin','Lone Star','6-4','340','Est. 2','Honorable mention All-Lone Star at offensive tackle.', T],
  ['LT','Ian Polk','Eastern New Mexico','Lone Star','6-4','300','Est. 3','Honorable mention All-Lone Star at offensive tackle.', T],
  ['LT','Matthew Leber','Western New Mexico','Lone Star','6-4','280','Est. 3','Honorable mention All-Lone Star at offensive tackle.', T + ' One roster spot lists 6-2.'],
  ['LT','Michael Cook','Western New Mexico','Lone Star','6-4','270','Est. 3','Honorable mention All-Lone Star at offensive tackle as a redshirt freshman.', T + ' Light. One roster spot lists 5-11; confirm height.'],
  ['LT','Evin James','CSU Pueblo','RMAC','6-5','280','Est. 2','First team All-RMAC. Second team D2CCA All-Super Region 4.', OLX + ' Light.'],
  ['LT','Kaleb McCullough','Northwest Missouri','MIAA','6-2','282','Est. 2','First team All-MIAA. First team D2CCA All-Super Region 4. Started all 12 games at left tackle in 2025. AFCA Division II second team All-American. D2Football.com Elite 100 preseason list for 2026.', 'Listed OL at 6-2, but he started all 12 games at left tackle and made All-American there. Under the 6-3 height rule; kept for production.'],
  ['LT','Isaiah Simpson','Ouachita Baptist','GAC','6-2','305','Est. 3','Second team D2CCA All-Super Region 4 as a sophomore.', 'Listed OL. Roster table says 6-2, 305; one listing says 6-8, 310. Confirm.'],
  ['LT','Magnus Wright','Minnesota State','NSIC','6-5','300','Est. 3','First team All-NSIC South. First team D2CCA All-Super Region 3 as a sophomore.', 'Listed OL. Player page says 6-5, 300; roster table says 6-4, 290.'],
  ['LT','Keats Dyslin','Minnesota State','NSIC','6-6','290','Est. 2','First team All-NSIC South. Second team D2CCA All-Super Region 3.', OLX],
  ['LT','Cayden Van Horssen','Augustana (S.D.)','NSIC','6-4','280','Est. 3','First team All-NSIC South as a redshirt freshman.', OLX],
  ['LT','David Lundstrom','Minnesota Duluth','NSIC','6-4','295','Est. 2','First team All-NSIC North.', OLX],
  ['S','Jeremiah Conaway','Texas A&M-Kingsville','Lone Star','6-3','190','Est. 2','First team All-Lone Star at safety. Lone Star Academic Player of the Year.', 'Listed S. Best size at safety in this pool.'],
  ['S','Miles Hill','West Texas A&M','Lone Star','6-1','215','Est. 2','First team All-Lone Star at safety.', 'Roster is split: one listing says LB 6-1, 215, another says DB 6-2, 210. Confirm position on film.'],
  ['S','Omar Lazcano','Central Washington','Lone Star','6-1','180','Est. 2','First team All-Lone Star at safety.', 'Listed S.'],
  ['S','Brycen Lewis','Midwestern State','Lone Star','6-3','195','Est. 2','Second team All-Lone Star at safety.', 'Listed S.'],
  ['S','Nicholas Butler','UT Permian Basin','Lone Star','6-3','190','Est. 3','Second team All-Lone Star at safety. Second team D2CCA All-Super Region 4 as a sophomore.', 'Listed S.'],
  ['S','Jake Potucek','Midwestern State','Lone Star','6-0','185','Est. 3','Honorable mention All-Lone Star at safety.', 'Listed S.'],
  ['S','Brody Hayes','Washburn','MIAA','6-0','205','Est. 3','First team All-MIAA. Second team D2CCA All-Super Region 4 at safety as a sophomore.', 'Roster lists him at safety.'],
  ['S','Jonathan Coleman','Shepherd','PSAC','5-10','168','Est. 4','PSAC East Freshman of the Year. First team All-PSAC East. Three interceptions, two forced fumbles and 31 tackles as a true freshman.', DBX],
  ['S',"D'Myo Hunter",'Shepherd','PSAC','6-0','190','Est. 3','First team All-PSAC East as a redshirt freshman. Led Shepherd with 69 tackles and five pass breakups; also first team as a return man (12.8 yards per punt return).', DBX],
  ['S','Nevan Hopkins','California (Pa.)','PSAC','6-0','175','Est. 3','First team All-PSAC West as a sophomore.', DBX],
  ['S','Owen Suah','Slippery Rock','PSAC','5-10','180','Est. 2','First team All-PSAC West.', 'Listed DB. Transfer from D3 Delaware Valley; All-PSAC West in his first D2 season.'],
  ['S','Harold Hill IV','East Stroudsburg','PSAC','5-10','190','Est. 2','First team All-PSAC East.', DBX + ' Height suggests corner.'],
  ['S','Elijah Motley','West Chester','PSAC','5-11','180','Est. 3','Second team All-PSAC East as a redshirt freshman. 32 tackles, nine pass breakups, two interceptions and a forced fumble in 2026.', DBX],
  ['S','Reggie Snowden','Shepherd','PSAC','5-10','180','Est. 2','Second team All-PSAC East.', DBX],
  ['S','Nate Deanes','Edinboro','PSAC','5-9','170','Est. 2','Second team All-PSAC West. PSAC West Defensive Player of the Week in November 2025 (nine solo tackles, two TFL, a forced fumble and a fumble-return touchdown).', 'Roster lists him at safety.'],
  ['S','Darian Nelson','California (Pa.)','PSAC','6-1','200','Est. 3','Second team All-PSAC West as a sophomore.', DBX],
  ['S','Malcolm Roy','Clarion','PSAC','5-10','175','Est. 3','Second team All-PSAC West as a sophomore.', 'Listed DB. Transfer from D3 Misericordia.'],
  ['S','David Fairer','Gannon','PSAC','6-1','180','Est. 1','Second team All-PSAC West. 42 tackles and two interceptions in 11 games in 2025.', DBX + ' R-Jr.; confirm eligibility.'],
  ['S','Calvin Moore','Minot State','NSIC','5-10','180','Est. 2','Second team All-NSIC North.', 'Roster lists him at safety.'],
  ['S','Jermaine Hampton Jr.','Augustana (S.D.)','NSIC','6-2','184','Est. 2','Second team All-NSIC South. First team All-NSIC in 2025 (19 tackles, a sack, five pass breakups).', DBX]
];
const NAIA = [
  ['LT','Brandon Kjetland','Dakota State (S.D.)','Frontier','6-5','310','Est. 2','First team All-Frontier East.', OLX],
  ['LT',"Shannen O'Brien",'Montana Tech','Frontier','6-3','300','Est. 2','First team All-Frontier East. Montana Tech went 12-1.', OLX],
  ['LT','Zach Tierney','Montana Tech','Frontier','6-3','300','Est. 2','First team All-Frontier East.', OLX],
  ['LT','Dylan Post','Rocky Mountain (Mont.)','Frontier','6-7','330','Est. 1','First team All-Frontier East.', 'Listed OL at 6-7, 330. The Rocky 2025 preview had him at left guard. New Mexico State transfer. Confirm tackle reps on film. R-Jr.; confirm eligibility.'],
  ['LT','Landen Thompson','Dickinson State (N.D.)','Frontier','6-5','340','Est. 3','Second team All-Frontier East as a sophomore. Dickinson State game notes list him as the starting left tackle.', 'Listed OL; game notes say he starts at left tackle.'],
  ['LT','Kyler Stein','College of Idaho','Frontier','6-1','295','Est. 3','First team All-Frontier West as a redshirt freshman. College of Idaho was the No. 1 NAIA playoff seed.', OLX],
  ['LT','Nolan Kim','Simpson (Calif.)','Frontier','','','Est. 3','First team All-Frontier West as a redshirt freshman.', 'Roster is split: one listing says C 6-3, 290, another says LB 5-9, 215. Likely a center. Confirm.'],
  ['LT','Ryan Fehr','Carroll (Mont.)','Frontier','5-11','280','Est. 2','Second team All-Frontier West.', OLX],
  ['LT','Max Larson','College of Idaho','Frontier','6-5','300','Est. 1','Second team All-Frontier West.', OLX + ' R-Jr.; confirm eligibility.'],
  ['LT','Camden Taylor','Eastern Oregon','Frontier','6-2','250','Est. 2','Second team All-Frontier West.', OLX],
  ['LT','Keegun Beims','Tabor','KCAC','6-1','285','Est. 2','First team All-KCAC Kessinger Division.', OLX],
  ['LT','Isaiah Davis','Evangel','KCAC','6-1','290','Est. 2','First team All-KCAC Kessinger Division.', OLX],
  ['LT','Tavano Baptiste','Avila','KCAC','','','Est. 4','First team All-KCAC Kessinger Division as a freshman.', OLX + ' ' + SZ],
  ['LT','William Linenberger','Ottawa (Kan.)','KCAC','6-0','275','Est. 2','Second team All-KCAC Kessinger Division.', 'Roster is split: OL 6-0, 275 in one listing, DL 5-11, 255 in another. Short for a tackle.'],
  ['LT','Cash Moore','Bethany (Kan.)','KCAC','','','Est. 4','Second team All-KCAC Kessinger Division as a freshman.', OLX + ' ' + SZ],
  ['LT','Chris Foster','McPherson','KCAC','6-0','283','Est. 1','First team All-KCAC Bissell Division.', OLX + ' R-Jr.; confirm eligibility.'],
  ['LT','Jackson Weibling','Friends','KCAC','6-0','255','Est. 3','First team All-KCAC Bissell Division as a sophomore.', OLX],
  ['LT','Jalin Scott',"Saint Mary (Kan.)",'KCAC','','','Est. 2','First team All-KCAC Bissell Division.', OLX + ' ' + SZ],
  ['LT','Connor Herman','Friends','KCAC','6-4','275','Est. 3','Second team All-KCAC Bissell Division as a sophomore.', OLX],
  ['LT','Samuel Lanza-Ruffino','Kansas Wesleyan','KCAC','6-1','295','Est. 2','Second team All-KCAC Bissell Division.', OLX],
  ['S','Zamarion Manuel','Friends','KCAC','6-0','160','Est. 2','First team All-KCAC Bissell Division. NAIA national Defensive Player of the Week (PrestoSports) after two pick-sixes in one game.', DBX],
  ['S','Chase Thompson','McPherson','KCAC','5-10','175','Est. 3','First team All-KCAC Bissell Division as a sophomore. Opened 2026 with five solo tackles, a TFL and an interception.', DBX],
  ['S','Jackson Meadows','Southwestern (Kan.)','KCAC','5-11','175','Est. 1','First team All-KCAC Bissell Division.', DBX + ' R-Jr.; confirm eligibility.'],
  ['S','Jaylan Davis','McPherson','KCAC','5-11','165','Est. 3','Second team All-KCAC Bissell Division as a sophomore.', DBX],
  ['S','Mikah Rocco','Friends','KCAC','5-9','175','Est. 3','Second team All-KCAC Bissell Division as a sophomore.', DBX],
  ['S','Tradarrious Coleman','McPherson','KCAC','6-1','185','Est. 2','Second team All-KCAC Bissell Division.', 'Roster lists him at cornerback, not safety. Probably remove.'],
  ['S','Jason Wickliff','Southwestern (Kan.)','KCAC','5-9','170','Est. 3','Honorable mention All-KCAC Bissell Division as a sophomore.', 'Roster lists him at cornerback, not safety. Probably remove.'],
  ['S','Brandon King','Tabor','KCAC','5-9','170','Est. 2','First team All-KCAC Kessinger Division.', DBX],
  ['S','Braden Purifoy','Avila','KCAC','','','Est. 3','First team All-KCAC Kessinger Division as a sophomore.', DBX + ' ' + SZ],
  ['S','Cullen Snow','Evangel','KCAC','6-0','175','Est. 2','Second team All-KCAC Kessinger Division.', DBX],
  ['S','Jaden Lewis','Evangel','KCAC','5-10','165','Est. 3','Second team All-KCAC Kessinger Division as a sophomore.', DBX],
  ['S','Kenneth Spring','Evangel','KCAC','5-10','189','Est. 1','Second team All-KCAC Kessinger Division.', DBX + ' R-Jr.; confirm eligibility.'],
  ['S','Derrick King','Tabor','KCAC','5-10','170','Est. 3','Honorable mention All-KCAC Kessinger Division as a redshirt freshman.', DBX],
  ['S','Dior Evans','Mayville State (N.D.)','Frontier','5-11','169','Est. 3','First team All-Frontier East as a sophomore.', DBX],
  ['S','Ryan Racht','Dickinson State (N.D.)','Frontier','6-1','188','Est. 2','Second team All-Frontier East.', DBX],
  ['S','Jayson Cady','Rocky Mountain (Mont.)','Frontier','6-0','190','Est. 3','Second team All-Frontier East as a redshirt freshman. Frontier Defensive Player of the Week in October.', DBX],
  ['S','Kolbe Coey','Carroll (Mont.)','Frontier','6-0','200','Est. 3','First team All-Frontier West as a redshirt freshman.', DBX],
  ['S','Trey Jorgensen','College of Idaho','Frontier','5-11','195','Est. 2','First team All-Frontier West.', DBX],
  ['S','Connor Dunlea','Montana Western','Frontier','5-11','180','Est. 2','Second team All-Frontier West. Frontier Defensive Player of the Week in October 2025 (nine tackles, an interception, two breakups at Southern Oregon).', DBX],
  ['S','Antonio Vasquez Williams','Southern Oregon','Frontier','6-0','170','Est. 3','Second team All-Frontier West as a sophomore.', DBX]
];

const STARTERS = {
  'G6-LT-S-2027':   { label: 'G6 left tackles and safeties',   level: 'G6',   rows: G6.map(row('G6')) },
  'D2-LT-S-2027':   { label: 'D2 left tackles and safeties',   level: 'D2',   rows: D2.map(fixOL).map(row('D2')) },
  'NAIA-LT-S-2027': { label: 'NAIA left tackles and safeties', level: 'NAIA', rows: NAIA.map(fixOL).map(row('NAIA')) }
};
Object.assign(STARTERS, require('./production-leaders').STARTERS);
module.exports = { STARTERS };
