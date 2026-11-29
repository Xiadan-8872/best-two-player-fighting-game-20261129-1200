// Ember Clash — headless logic tests. They import the game's own combat and match code
// and run it in Node with no browser, no canvas and no audio.
//   node test-fight.mjs
import { MOVES } from './game/src/config.js';
import { createFighter, tryStartAttack } from './game/src/fighter.js';
import { resolveAttack, createCombatState } from './game/src/combat.js';
import { createRandom } from './game/src/random.js';
import {
  PHASE_FIGHT, PHASE_MATCH_END, PHASE_ROUND_END, createMatch, stepMatch,
} from './game/src/match.js';

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function blankIntent() {
  return { left: false, right: false, jump: false, block: false, jab: false, kick: false, special: false };
}

/** Step a match until its phase leaves FIGHT, or the frame budget runs out. */
function stepUntil(match, i1, i2, budget = 600) {
  for (let i = 0; i < budget; i += 1) {
    stepMatch(match, i1, i2);
    if (match.phase !== PHASE_FIGHT) return i;
  }
  return -1;
}

function inRangePair() {
  const rng = createRandom(7);
  const p1 = createFighter('kestrel', 560, 1);
  const p2 = createFighter('boulder', 700, -1);
  return { rng, p1, p2 };
}

// 1. A jab deals exactly its listed damage.
{
  const { rng, p1, p2 } = inRangePair();
  const combat = createCombatState();
  const started = tryStartAttack(p1, 'jab');
  check('jab starts from idle', started);
  for (let i = 0; i < MOVES.jab.startup + 1; i += 1) p1.attack.frame += 1;
  const result = resolveAttack(combat, p1, p2, rng);
  check('jab lands in range', result === 'hit', `got ${result}`);
  check('jab deals 5 damage', p2.hp === 95, `hp is ${p2.hp}`);
}

// 2. A blocked hit is exactly 1 chip damage, never the full hit.
{
  const { rng, p1, p2 } = inRangePair();
  const combat = createCombatState();
  p2.blocking = true;
  p2.state = 'block';
  tryStartAttack(p1, 'kick');
  for (let i = 0; i < MOVES.kick.startup + 1; i += 1) p1.attack.frame += 1;
  const result = resolveAttack(combat, p1, p2, rng);
  check('blocked kick reads as block', result === 'block', `got ${result}`);
  check('block chip damage is exactly 1', p2.hp === 99, `hp is ${p2.hp}`);
}

// 3. The special costs 50 meter and is refused below 50.
{
  const p1 = createFighter('kestrel', 400, 1);
  p1.meter = 40;
  const refused = tryStartAttack(p1, 'special');
  check('special refused below 50 meter', refused === false, `started=${refused}`);
  check('refused special keeps its meter', p1.meter === 40, `meter is ${p1.meter}`);
  p1.meter = 50;
  const fired = tryStartAttack(p1, 'special');
  check('special starts at exactly 50 meter', fired === true);
  check('special costs 50 meter', p1.meter === 0, `meter is ${p1.meter}`);
}

// 4. A KO ends the round, and the winner takes it.
{
  const match = createMatch(7);
  match.phase = PHASE_FIGHT;
  match.phaseFrames = 100;
  match.timerFrames = 3600;
  match.p1.x = 560;
  match.p2.x = 700;
  match.p1.facing = 1;
  match.p2.facing = -1;
  match.p2.hp = 5;
  const jab = blankIntent();
  jab.jab = true;
  stepUntil(match, jab, blankIntent(), 120);
  check('KO ends the round', match.phase === PHASE_ROUND_END, `phase is ${match.phase}`);
  check('KO round goes to the survivor', match.roundWinner === match.p1);
  check('KO winner takes one round', match.p1.wins === 1, `wins=${match.p1.wins}`);
}

// 5. A timeout awards the round to the fighter with more health.
{
  const match = createMatch(7);
  match.phase = PHASE_FIGHT;
  match.phaseFrames = 100;
  match.timerFrames = 3;
  match.p1.hp = 80;
  match.p2.hp = 40;
  stepUntil(match, blankIntent(), blankIntent(), 60);
  check('timeout ends the round', match.phase === PHASE_ROUND_END, `phase is ${match.phase}`);
  check('timeout round goes to higher HP', match.roundWinner === match.p1);
  check('timeout winner takes one round', match.p1.wins === 1, `wins=${match.p1.wins}`);
}

// 6. A timeout on equal health replays the round with no win.
{
  const match = createMatch(7);
  match.phase = PHASE_FIGHT;
  match.phaseFrames = 100;
  match.timerFrames = 3;
  match.p1.hp = 60;
  match.p2.hp = 60;
  stepUntil(match, blankIntent(), blankIntent(), 60);
  check('equal-HP timeout ends the round', match.phase === PHASE_ROUND_END, `phase is ${match.phase}`);
  check('equal-HP timeout awards nobody', match.roundWinner === null);
  check('equal-HP timeout takes no round', match.p1.wins === 0 && match.p2.wins === 0);
}

// 7. Best of 3: two rounds win the match.
{
  const match = createMatch(7);
  match.phase = PHASE_FIGHT;
  match.phaseFrames = 100;
  match.timerFrames = 3;
  match.p1.hp = 90;
  match.p2.hp = 10;
  stepUntil(match, blankIntent(), blankIntent(), 60);
  check('first round won', match.p1.wins === 1, `wins=${match.p1.wins}`);
  // Let the round-end pause run out so the next round starts.
  for (let i = 0; i < 400 && match.phase !== PHASE_FIGHT; i += 1) {
    stepMatch(match, blankIntent(), blankIntent());
  }
  check('second round starts', match.phase === PHASE_FIGHT && match.round === 2, `phase=${match.phase} round=${match.round}`);
  match.timerFrames = 3;
  match.p1.hp = 90;
  match.p2.hp = 10;
  stepUntil(match, blankIntent(), blankIntent(), 60);
  for (let i = 0; i < 400 && match.phase !== PHASE_MATCH_END; i += 1) {
    stepMatch(match, blankIntent(), blankIntent());
  }
  check('two rounds win the match', match.phase === PHASE_MATCH_END, `phase is ${match.phase}`);
  check('match winner is P1', match.winner === match.p1);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
