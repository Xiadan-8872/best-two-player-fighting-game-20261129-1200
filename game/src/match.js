// Ember Clash — the match. One job: rounds, timer, phases and the win. It owns the two
// fighters, the combat state and the announcements, and steps the whole fight forward one
// fixed frame at a time. It knows nothing about the keyboard or the canvas.
import {
  GROUND_Y, HP_MAX, INTRO_FRAMES, METER_MAX, ROUND_END_FRAMES, ROUND_FRAMES,
  ROUNDS_TO_WIN, START_X,
} from './config.js';
import { createRandom } from './random.js';
import { createFighter, separateFighters, updateFighter, STATE_KO, STATE_WIN } from './fighter.js';
import {
  createCombatState, maybeFireSpecial, resolveAttack, updateEffects, updateProjectiles,
} from './combat.js';
import { decideAiIntent } from './ai.js';

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_ROUND_END = 'roundEnd';
export const PHASE_MATCH_END = 'matchEnd';

function blankIntent() {
  return { left: false, right: false, jump: false, block: false, jab: false, kick: false, special: false };
}

export function createMatch(seed, demo = false) {
  const rng = createRandom(seed);
  const match = {
    seed,
    demo,
    rng,
    p1: createFighter('kestrel', START_X.p1, 1),
    p2: createFighter('boulder', START_X.p2, -1),
    combat: createCombatState(),
    phase: PHASE_INTRO,
    phaseFrames: 0,
    round: 1,
    timerFrames: ROUND_FRAMES,
    winner: null,
    roundWinner: null,
    announcement: 'ROUND 1',
    aiCooldownP1: 0,
    aiCooldownP2: 0,
    muted: false,
    events: [],
  };
  return match;
}

export function resetRound(match) {
  match.p1 = createFighter('kestrel', START_X.p1, 1);
  match.p2 = createFighter('boulder', START_X.p2, -1);
  match.p1.wins = match.p1Wins ?? 0;
  match.p2.wins = match.p2Wins ?? 0;
  match.combat = createCombatState();
  match.phase = PHASE_INTRO;
  match.phaseFrames = 0;
  match.timerFrames = ROUND_FRAMES;
  match.roundWinner = null;
  match.announcement = `ROUND ${match.round}`;
}

function awardRound(match, winner) {
  match.roundWinner = winner;
  winner.wins += 1;
  if (winner === match.p1) match.p1Wins = match.p1.wins;
  if (winner === match.p2) match.p2Wins = match.p2.wins;
  match.phase = PHASE_ROUND_END;
  match.phaseFrames = 0;
  match.announcement = winner.hp <= 0 ? 'DRAW' : 'K.O.!';
  if (winner === match.p1) {
    match.p1.state = STATE_WIN;
    match.p1.stateFrames = 0;
    match.p2.state = STATE_KO;
    match.p2.stateFrames = 0;
  } else {
    match.p2.state = STATE_WIN;
    match.p2.stateFrames = 0;
    match.p1.state = STATE_KO;
    match.p1.stateFrames = 0;
  }
  match.events.push('ko');
}

function endRoundByTimeout(match) {
  if (match.p1.hp === match.p2.hp) {
    // Equal health on timeout: the round is replayed, nobody takes it.
    match.announcement = 'DRAW — REPLAY';
    match.phase = PHASE_ROUND_END;
    match.phaseFrames = 0;
    match.roundWinner = null;
    match.events.push('timeout-draw');
    return;
  }
  const winner = match.p1.hp > match.p2.hp ? match.p1 : match.p2;
  match.announcement = 'TIME!';
  match.roundWinner = winner;
  winner.wins += 1;
  if (winner === match.p1) match.p1Wins = match.p1.wins;
  if (winner === match.p2) match.p2Wins = match.p2.wins;
  match.phase = PHASE_ROUND_END;
  match.phaseFrames = 0;
  if (winner === match.p1) {
    match.p1.state = STATE_WIN;
    match.p1.stateFrames = 0;
    match.p2.state = STATE_KO;
    match.p2.stateFrames = 0;
  } else {
    match.p2.state = STATE_WIN;
    match.p2.stateFrames = 0;
    match.p1.state = STATE_KO;
    match.p1.stateFrames = 0;
  }
  match.events.push('timeout');
}

function advanceAfterRound(match) {
  if (match.demo) {
    // The attract-mode demo never ends: it just starts a fresh round.
    match.round = 1;
    match.p1Wins = 0;
    match.p2Wins = 0;
    resetRound(match);
    return;
  }
  if (match.roundWinner === null) {
    resetRound(match);
    return;
  }
  if (match.roundWinner.wins >= ROUNDS_TO_WIN) {
    match.winner = match.roundWinner;
    match.phase = PHASE_MATCH_END;
    match.phaseFrames = 0;
    match.announcement = `${match.winner.name} WINS!`;
    match.events.push('match');
    return;
  }
  match.round += 1;
  resetRound(match);
}

/** Step the match one fixed frame. Intents are {left,right,jump,block,jab,kick,special}. */
export function stepMatch(match, intent1, intent2) {
  match.events = [];
  const combat = match.combat;

  if (match.phase === PHASE_INTRO) {
    match.phaseFrames += 1;
    if (match.phaseFrames >= INTRO_FRAMES) {
      match.phase = PHASE_FIGHT;
      match.phaseFrames = 0;
      match.announcement = 'FIGHT!';
      match.events.push('bell');
    }
    return match.events;
  }

  if (match.phase === PHASE_ROUND_END) {
    updateEffects(combat);
    match.phaseFrames += 1;
    if (match.phaseFrames >= ROUND_END_FRAMES) advanceAfterRound(match);
    return match.events;
  }

  if (match.phase === PHASE_MATCH_END) {
    updateEffects(combat);
    match.phaseFrames += 1;
    return match.events;
  }

  // PHASE_FIGHT
  if (combat.hitstop > 0) {
    combat.hitstop -= 1;
    updateEffects(combat);
    return match.events;
  }

  match.timerFrames -= 1;
  const i1 = intent1 ?? blankIntent();
  const i2 = intent2 ?? blankIntent();
  updateFighter(match.p1, i1, match.p2);
  updateFighter(match.p2, i2, match.p1);
  separateFighters(match.p1, match.p2);
  maybeFireSpecial(combat, match.p1);
  maybeFireSpecial(combat, match.p2);
  const r1 = resolveAttack(combat, match.p1, match.p2, match.rng);
  const r2 = resolveAttack(combat, match.p2, match.p1, match.rng);
  if (r1 === 'hit' || r2 === 'hit') match.events.push('hit');
  if (r1 === 'block' || r2 === 'block') match.events.push('block');
  updateProjectiles(combat, match.p1, match.p2, match.rng);
  updateEffects(combat);

  if (match.p1.hp <= 0 || match.p2.hp <= 0) {
    if (match.p1.hp <= 0 && match.p2.hp <= 0) {
      // Double KO: nobody takes the round.
      match.announcement = 'DOUBLE K.O. — REPLAY';
      match.phase = PHASE_ROUND_END;
      match.phaseFrames = 0;
      match.roundWinner = null;
      match.events.push('ko');
    } else {
      awardRound(match, match.p1.hp <= 0 ? match.p2 : match.p1);
    }
    return match.events;
  }

  if (match.timerFrames <= 0) {
    endRoundByTimeout(match);
    return match.events;
  }

  return match.events;
}

/** One AI step for the attract-mode demo (both sides) or a single AI side. */
export function stepDemo(match) {
  const i1 = decideAiIntent(match.p1, match.p2, match.rng, match);
  const i2 = decideAiIntent(match.p2, match.p1, match.rng, match);
  return stepMatch(match, i1, i2);
}

/** Remaining seconds on the round clock, whole. */
export function timerSeconds(match) {
  return Math.max(0, Math.ceil(match.timerFrames / 60));
}

export { GROUND_Y, HP_MAX, METER_MAX };
