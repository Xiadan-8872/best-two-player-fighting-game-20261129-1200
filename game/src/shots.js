// Ember Clash — the screenshot scenes behind ?shot=clash|special|air|ko. Each one stages a
// real fight state with the game's own combat code (a real kick landing, a real special
// firing), from the seeded RNG, so the same seed always gives the same frame. Nothing here
// is drawn by hand: the renderer paints the staged match exactly as it paints a live fight.
import { GROUND_Y, MOVES } from './config.js';
import { PHASE_FIGHT, PHASE_ROUND_END, createMatch } from './match.js';
import { resolveAttack, maybeFireSpecial } from './combat.js';
import { STATE_ATTACK, STATE_BLOCK, STATE_KO, STATE_WIN } from './fighter.js';
import { SCREEN_FIGHT } from './render.js';

/** Place the fighters and set the clock for a mid-fight scene. */
function midFight(match, x1, x2, timerSeconds) {
  match.phase = PHASE_FIGHT;
  match.phaseFrames = 100;
  match.announcement = '';
  match.timerFrames = timerSeconds * 60;
  match.p1.x = x1;
  match.p2.x = x2;
  match.p1.facing = 1;
  match.p2.facing = -1;
  match.p1.y = GROUND_Y;
  match.p2.y = GROUND_Y;
  match.p1.onGround = true;
  match.p2.onGround = true;
}

function stageClash(match) {
  midFight(match, 560, 700, 45);
  // Boulder's kick is on its first active frame; Kestrel is about to eat it.
  match.p2.state = STATE_ATTACK;
  match.p2.stateFrames = 0;
  match.p2.attack = { name: 'kick', move: MOVES.kick, frame: MOVES.kick.startup, hasHit: false, fired: false };
  resolveAttack(match.combat, match.p2, match.p1, match.rng);
  // Freeze the impact frame: hitstop, sparks and the floating 9 all stay on screen.
  match.combat.hitstop = 6;
}

function stageSpecial(match) {
  midFight(match, 420, 900, 50);
  match.p1.meter = 100;
  match.p1.state = STATE_ATTACK;
  match.p1.stateFrames = 0;
  match.p1.attack = { name: 'special', move: MOVES.special, frame: MOVES.special.startup, hasHit: false, fired: false };
  maybeFireSpecial(match.combat, match.p1);
  // Let the wave travel mid-screen so it reads as a projectile, not a muzzle flash.
  for (let i = 0; i < 25; i += 1) {
    for (const projectile of match.combat.projectiles) projectile.x += projectile.vx;
  }
  // Boulder braces behind a block as the wave comes in.
  match.p2.state = STATE_BLOCK;
  match.p2.stateFrames = 0;
  match.p2.blocking = true;
}

function stageAir(match) {
  midFight(match, 620, 780, 38);
  // Kestrel is high in the air, leg extended in a jump kick over Boulder.
  match.p1.y = GROUND_Y - 175;
  match.p1.vy = -2;
  match.p1.onGround = false;
  match.p1.attack = { name: 'kick', move: MOVES.kick, frame: MOVES.kick.startup, hasHit: false, fired: false };
  match.p1.state = STATE_ATTACK;
  match.p1.stateFrames = 0;
}

function stageKo(match) {
  midFight(match, 560, 720, 12);
  match.p2.hp = 0;
  match.p2.state = STATE_KO;
  match.p2.stateFrames = 0;
  match.p1.state = STATE_WIN;
  match.p1.stateFrames = 0;
  match.p1.wins = 1;
  match.roundWinner = match.p1;
  match.phase = PHASE_ROUND_END;
  match.phaseFrames = 6;
  match.announcement = 'K.O.!';
  // A last burst of sparks where the final blow landed.
  for (let i = 0; i < 10; i += 1) {
    const angle = match.rng.range(0, Math.PI * 2);
    const speed = match.rng.range(2, 7);
    match.combat.particles.push({
      x: match.p2.x - 20, y: match.p2.y - 180,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2,
      life: match.rng.int(10, 22), maxLife: 22, size: match.rng.range(3, 7),
      color: i % 3 === 0 ? '#ffffff' : match.p1.colors.accent,
    });
  }
  match.combat.floaters.push({ x: match.p2.x - 20, y: match.p2.y - 200, text: '14', color: '#ffffff', life: 42, maxLife: 42 });
}

/**
 * Build the named scene from a fresh seeded match and return the match plus the screen
 * the renderer should draw over it. Unknown names fall back to the clash.
 */
export function stageShot(name, seed) {
  const match = createMatch(seed);
  if (name === 'special') stageSpecial(match);
  else if (name === 'air') stageAir(match);
  else if (name === 'ko') stageKo(match);
  else stageClash(match);
  return { match, screen: SCREEN_FIGHT };
}
