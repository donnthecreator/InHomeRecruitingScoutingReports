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
  ['LT','Reese Tripp','Middle Tennessee','Conference USA',null,null,'Est. 1','Second team All-CUSA.','No PFF grade pulled. Size needed.'],
  ['LT','Myles Joseph','Sam Houston','Conference USA','6-4','320','Est. 4','CUSA All-Freshman. Started the first 10 games at left tackle as a true freshman.','Missed the last two games hurt; check the injury. No PFF grade pulled. Size is his recruiting listing.'],
  ['LT',"J'Ven Williams",'Charlotte','American','6-5','325','Est. 1','Starting left tackle.','PFF 59.3 (383rd of 654), 719 snaps.'],
  ['LT','Gabriel Arena','Buffalo','MAC','6-4','292','Est. 1','Starting left tackle.','PFF 59.3 (383rd of 654), 876 snaps. Light.'],
  ['LT','Dominic Steward','Tulane','American','6-5','280','Est. 2','Redshirt sophomore left tackle.','PFF 58.9 (395th of 654), 512 snaps. Light.'],
  ['LT','Brayden Walton','Fresno State','Pac-12','6-8','325','Est. 3','Honorable mention All-Pac-12 as a sophomore.','PFF 55.1 (485th of 654), 637 snaps. A size and years-left projection.'],
  ['LT','Anthony Caccese','Delaware','Conference USA',null,null,'Est. 1','Starting left tackle.','Athlon preseason second team All-CUSA. No PFF grade pulled. Size needed.'],
  ['LT','Ross Liegel','Northern Illinois','Mountain West',null,null,'Est. 2','Returning starter at left tackle.','No PFF grade pulled; confirm he held the job all year. Size needed.'],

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
  ['S','George Mullins','Delaware','Conference USA',null,null,'Est. 3','First team All-CUSA as a redshirt freshman.','No PFF grade pulled. Size needed.'],
  ['S','Jordan McRae','Louisiana Tech','Sun Belt',null,null,'Est. 2','First team All-Sun Belt.','Depth chart has him at free safety, PFF does not list him with their safeties. Confirm position. Size needed.'],
  ['S','Brevin Hamblin','Utah State','Pac-12',null,null,'Est. 1','First team All-Pac-12.','Listed a senior; confirm eligibility. No PFF grade pulled. Size needed.'],
  ['S','Justin Taylor','Central Michigan','MAC',null,null,'Est. 1','Second team All-MAC.','No PFF grade pulled. Size needed.'],
  ['S','DJ Walker','Ohio','MAC',null,null,'Est. 1','Third team All-MAC.','No PFF grade pulled. Size needed.'],
  ['S','Kyon Conyers','Northern Illinois','Mountain West',null,null,'Est. 2','12 games, 71 tackles, 2.5 TFL, pick six. Previously at Long Island.','No PFF grade pulled. Size needed.'],
  ['S','Jones Thomas','Wyoming','Mountain West','6-2','202','Est. 1','Honorable mention All-Mountain West. 70 tackles, 2 INT, 10 pass breakups.','No PFF grade pulled.']
];
const row = ([position, name, school, conference, height, weight, yearsLeft, note, internal]) =>
  ({ position, name, school, conference, height, weight, yearsLeft, note, internal, status: 'review' });

const STARTERS = {
  'G6-LT-S-2027': { label: 'G6 left tackles and safeties', rows: G6.map(row) }
};
module.exports = { STARTERS };
