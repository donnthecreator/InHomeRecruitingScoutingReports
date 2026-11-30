/* =====================================================================
   lib/sports.js
   A multisport high school runs one board per sport. Football keeps the
   school's plain code (KNIGHTS26); every other sport is the same code
   with a suffix (KNIGHTS26-MBB). The suffix decides the sport.

   On a sport board the player's position, height and weight are kept on
   the board row (program_prospects), not on the shared prospect record,
   so a two-sport athlete reads "G" on the basketball board and "WR" on
   the football board, and a basketball guard is never filed as an
   offensive guard on the football side.
===================================================================== */
const SPORTS = {
  MBB: 'Boys Basketball',
  WBB: 'Girls Basketball',
  BSB: 'Baseball',
  SB:  'Softball',
  VB:  'Volleyball',
  TF:  'Track & Field',
};
function sportOf(program) {
  const m = String(program || '').toUpperCase().match(/-([A-Z]+)$/);
  return m && SPORTS[m[1]] ? { key: m[1], label: SPORTS[m[1]] } : null;
}
module.exports = { SPORTS, sportOf };
