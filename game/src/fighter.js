// Ember Clash — one fighter: body, state machine and movement. One job: what a fighter
// is and how it moves. Hit resolution lives in combat.js, the round in match.js.
import {
  FIGHTERS, GRAVITY, GROUND_Y, HP_MAX, METER_MAX, MOVES, WALL_LEFT, WALL_RIGHT,
} from './config.js';

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_ATTACK = 'attack';
export const STATE_BLOCK = 'block';
export const STATE_HIT = 'hit';
export const STATE_KO = 'ko';
export const STATE_WIN = 'win';

export function createFighter(kind, x, facing) {
  const spec = FIGHTERS[kind];
  return {
    kind,
    name: spec.name,
    title: spec.title,
    height: spec.height,
    width: spec.width,
    walkSpeed: spec.walkSpeed,
    jumpVelocity: spec.jumpVelocity,
    damageMult: spec.damageMult,
    colors: {
      primary: spec.primary, secondary: spec.secondary, accent: spec.accent,
      skin: spec.skin, dark: spec.dark,
    },
    x,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing,
    hp: HP_MAX,
    meter: 0,
    state: STATE_IDLE,
    stateFrames: 0,
    attack: null,
    blocking: false,
    onGround: true,
    wins: 0,
    animTime: 0,
    walkCycle: 0,
  };
}

/** Start an attack if the fighter is free to act; returns true when it started. */
export function tryStartAttack(fighter, moveName) {
  if (fighter.state === STATE_KO || fighter.state === STATE_HIT) return false;
  if (fighter.state === STATE_ATTACK) return false;
  if (fighter.state === STATE_BLOCK) return false;
  if (moveName === 'special') {
    if (!fighter.onGround) return false;
    if (fighter.meter < 50) return false;
    fighter.meter -= 50;
  }
  const move = MOVES[moveName];
  fighter.state = STATE_ATTACK;
  fighter.stateFrames = 0;
  fighter.attack = { name: moveName, move, frame: 0, hasHit: false, fired: false };
  fighter.vx = 0;
  return true;
}

export function isAttackActive(fighter) {
  if (fighter.state !== STATE_ATTACK || !fighter.attack) return false;
  const frame = fighter.attack.frame;
  return frame >= fighter.attack.move.startup
    && frame < fighter.attack.move.startup + fighter.attack.move.active;
}

/** One fixed step of movement and state timing. Hit reactions are applied by combat.js. */
export function updateFighter(fighter, intent, opponent) {
  fighter.animTime += 1;
  fighter.stateFrames += 1;

  if (fighter.state === STATE_KO || fighter.state === STATE_WIN) {
    fighter.vx = 0;
    applyGravity(fighter);
    return;
  }

  if (fighter.state === STATE_HIT) {
    // Hitstun: the fighter reels, then recovers. stateFrames is set by combat.js.
    if (fighter.stateFrames >= fighter.hitstunFrames) {
      fighter.state = STATE_IDLE;
      fighter.stateFrames = 0;
    }
    applyGravity(fighter);
    return;
  }

  if (fighter.state === STATE_ATTACK) {
    const attack = fighter.attack;
    attack.frame += 1;
    const total = attack.move.startup + attack.move.active + attack.move.recovery;
    if (attack.frame >= total) {
      fighter.state = STATE_IDLE;
      fighter.stateFrames = 0;
      fighter.attack = null;
    }
    // A little forward drift on grounded attacks, none in the air.
    if (fighter.onGround) fighter.x += fighter.facing * 0.4;
    applyGravity(fighter);
    return;
  }

  // Free to act: face the opponent, walk, jump, block or start an attack.
  fighter.facing = opponent.x >= fighter.x ? 1 : -1;
  fighter.blocking = false;

  if (intent.block && fighter.onGround) {
    fighter.state = STATE_BLOCK;
    fighter.stateFrames = 0;
    fighter.blocking = true;
    fighter.vx = 0;
    return;
  }

  if (intent.jab && tryStartAttack(fighter, 'jab')) return;
  if (intent.kick && tryStartAttack(fighter, 'kick')) return;
  if (intent.special && tryStartAttack(fighter, 'special')) return;

  if (intent.jump && fighter.onGround) {
    fighter.vy = fighter.jumpVelocity;
    fighter.onGround = false;
    fighter.state = STATE_JUMP;
    fighter.stateFrames = 0;
  }

  let move = 0;
  if (intent.left) move -= 1;
  if (intent.right) move += 1;
  if (move !== 0) {
    // Walking backwards is a touch slower, as in most fighters.
    const speed = fighter.walkSpeed * (move === fighter.facing ? 1 : 0.8);
    fighter.vx = move * speed;
    if (fighter.onGround) {
      fighter.state = STATE_WALK;
      fighter.walkCycle += 1;
    }
  } else {
    fighter.vx = 0;
    if (fighter.onGround) fighter.state = STATE_IDLE;
  }

  fighter.x += fighter.vx;
  applyGravity(fighter);
}

function applyGravity(fighter) {
  if (!fighter.onGround) {
    fighter.vy += GRAVITY;
    fighter.y += fighter.vy;
    if (fighter.y >= GROUND_Y) {
      fighter.y = GROUND_Y;
      fighter.vy = 0;
      fighter.onGround = true;
      if (fighter.state === STATE_JUMP) {
        fighter.state = STATE_IDLE;
        fighter.stateFrames = 0;
      }
    }
  }
  if (fighter.x < WALL_LEFT + fighter.width / 2) fighter.x = WALL_LEFT + fighter.width / 2;
  if (fighter.x > WALL_RIGHT - fighter.width / 2) fighter.x = WALL_RIGHT - fighter.width / 2;
}

/** Keep the two fighters from standing inside each other. */
export function separateFighters(a, b) {
  const minGap = (a.width + b.width) / 2 + 6;
  const gap = b.x - a.x;
  if (Math.abs(gap) >= minGap) return;
  const overlap = minGap - Math.abs(gap);
  const dir = gap >= 0 ? 1 : -1;
  a.x -= (dir * overlap) / 2;
  b.x += (dir * overlap) / 2;
  if (a.x < WALL_LEFT + a.width / 2) a.x = WALL_LEFT + a.width / 2;
  if (b.x > WALL_RIGHT - b.width / 2) b.x = WALL_RIGHT - b.width / 2;
}
