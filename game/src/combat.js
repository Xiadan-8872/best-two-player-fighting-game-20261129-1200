// Ember Clash — combat resolution. One job: decide what happens when an attack lands.
// It owns hit detection, damage and chip, meter, hitstun, knockback, projectiles, hitstop,
// screen shake, spark particles and floating damage numbers.
import {
  BLOCK_CHIP, GROUND_Y, HITSTOP_JAB, HITSTOP_KICK, HITSTOP_SPECIAL, METER_MAX,
  MOVES, PROJECTILE_DAMAGE, PROJECTILE_SPEED, STAGE_WIDTH, WALL_LEFT, WALL_RIGHT,
} from './config.js';
import { STATE_HIT, STATE_KO, isAttackActive } from './fighter.js';

export function createCombatState() {
  return {
    projectiles: [],
    particles: [],
    floaters: [],
    hitstop: 0,
    shake: 0,
  };
}

function bodyBoxesOverlap(a, b) {
  const aTop = a.y - a.height;
  const bTop = b.y - b.height;
  return aTop < b.y && bTop < a.y;
}

/** The attack's reach box, in world coordinates, from the attacker's facing side. */
function attackReaches(attacker, move) {
  const reach = move.range + 10;
  const front = attacker.x + attacker.facing * (attacker.width / 2 + reach);
  return { near: attacker.x + attacker.facing * (attacker.width / 2), far: front };
}

function spawnSparks(combat, x, y, color, count, rng) {
  for (let i = 0; i < count; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(2, 9);
    combat.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      life: rng.int(10, 22),
      maxLife: 22,
      size: rng.range(3, 7),
      color: i % 3 === 0 ? '#ffffff' : color,
    });
  }
}

function addFloater(combat, x, y, text, color) {
  combat.floaters.push({ x, y, text, color, life: 42, maxLife: 42 });
}

/**
 * Resolve one attacker's active attack against the defender. Returns 'hit', 'block' or null.
 * Called once per frame while the attack is active; each attack lands at most once.
 */
export function resolveAttack(combat, attacker, defender, rng) {
  if (!isAttackActive(attacker) || !attacker.attack || attacker.attack.hasHit) return null;
  const move = attacker.attack.move;
  const box = attackReaches(attacker, move);
  const defenderFront = defender.x - defender.facing * (defender.width / 2);
  const defenderBack = defender.x + defender.facing * (defender.width / 2);
  const near = Math.min(box.near, box.far);
  const far = Math.max(box.near, box.far);
  const inRange = far >= Math.min(defenderFront, defenderBack)
    && near <= Math.max(defenderFront, defenderBack);
  if (!inRange || !bodyBoxesOverlap(attacker, defender)) return null;

  attacker.attack.hasHit = true;
  const damage = Math.max(1, Math.round(move.damage * attacker.damageMult));
  const hitX = defender.x - defender.facing * (defender.width / 2);
  const hitY = defender.y - defender.height * 0.62;

  if (defender.blocking && defender.onGround && defender.state !== STATE_HIT) {
    defender.hp = Math.max(0, defender.hp - BLOCK_CHIP);
    defender.meter = Math.min(METER_MAX, defender.meter + 2);
    attacker.meter = Math.min(METER_MAX, attacker.meter + 2);
    defender.stateFrames = 0;
    defender.hitstunFrames = move.blockstun;
    defender.state = STATE_HIT;
    spawnSparks(combat, hitX, hitY, '#9fd8ff', 8, rng);
    addFloater(combat, hitX, hitY - 30, 'BLOCK', '#9fd8ff');
    combat.hitstop = 2;
    combat.shake = Math.max(combat.shake, 3);
    return 'block';
  }

  defender.hp = Math.max(0, defender.hp - damage);
  defender.meter = Math.min(METER_MAX, defender.meter + move.meterGainTaken);
  attacker.meter = Math.min(METER_MAX, attacker.meter + move.meterGain);
  defender.vx = 0;
  defender.x += attacker.facing * move.push;
  if (defender.x < WALL_LEFT + defender.width / 2) defender.x = WALL_LEFT + defender.width / 2;
  if (defender.x > WALL_RIGHT - defender.width / 2) defender.x = WALL_RIGHT - defender.width / 2;
  defender.hitstunFrames = move.hitstun;
  defender.stateFrames = 0;
  defender.state = defender.hp <= 0 ? STATE_KO : STATE_HIT;
  spawnSparks(combat, hitX, hitY, attacker.colors.accent, move.kind === 'kick' ? 26 : 16, rng);
  addFloater(combat, hitX, hitY - 30, String(damage), '#ffffff');
  combat.hitstop = move.kind === 'kick' ? HITSTOP_KICK : HITSTOP_JAB;
  combat.shake = Math.max(combat.shake, move.kind === 'kick' ? 7 : 5);
  return 'hit';
}

/** Fire the special's projectile wave when the special's startup finishes. */
export function maybeFireSpecial(combat, attacker) {
  if (!attacker.attack || attacker.attack.name !== 'special' || attacker.attack.fired) return false;
  if (attacker.attack.frame < MOVES.special.startup) return false;
  attacker.attack.fired = true;
  combat.projectiles.push({
    x: attacker.x + attacker.facing * (attacker.width / 2 + 30),
    y: attacker.y - attacker.height * 0.55,
    vx: attacker.facing * PROJECTILE_SPEED,
    owner: attacker,
    damage: Math.max(1, Math.round(PROJECTILE_DAMAGE * attacker.damageMult)),
    color: attacker.colors.accent,
    life: 240,
  });
  return true;
}

function projectileHits(combat, projectile, defender, rng) {
  const dx = Math.abs(projectile.x - defender.x);
  if (dx > defender.width / 2 + 14) return false;
  const top = defender.y - defender.height;
  if (projectile.y < top || projectile.y > defender.y) return false;
  const hitY = projectile.y;
  if (defender.blocking && defender.onGround && defender.state !== STATE_HIT) {
    defender.hp = Math.max(0, defender.hp - BLOCK_CHIP);
    defender.meter = Math.min(METER_MAX, defender.meter + 2);
    defender.hitstunFrames = MOVES.special.blockstun;
    defender.stateFrames = 0;
    defender.state = STATE_HIT;
    spawnSparks(combat, projectile.x, hitY, '#9fd8ff', 8, rng);
    addFloater(combat, projectile.x, hitY - 30, 'BLOCK', '#9fd8ff');
    combat.hitstop = 2;
    combat.shake = Math.max(combat.shake, 3);
    return true;
  }
  defender.hp = Math.max(0, defender.hp - projectile.damage);
  defender.meter = Math.min(METER_MAX, defender.meter + MOVES.special.meterGainTaken);
  defender.hitstunFrames = MOVES.special.hitstun;
  defender.stateFrames = 0;
  defender.state = defender.hp <= 0 ? STATE_KO : STATE_HIT;
  defender.x += Math.sign(projectile.vx) * 8;
  spawnSparks(combat, projectile.x, hitY, projectile.color, 28, rng);
  addFloater(combat, projectile.x, hitY - 30, String(projectile.damage), '#ffffff');
  combat.hitstop = HITSTOP_SPECIAL;
  combat.shake = Math.max(combat.shake, 8);
  return true;
}

export function updateProjectiles(combat, defenderA, defenderB, rng) {
  for (const projectile of combat.projectiles) {
    projectile.x += projectile.vx;
    projectile.life -= 1;
    const target = projectile.owner === defenderA ? defenderB : defenderA;
    if (projectileHits(combat, projectile, target, rng)) projectile.life = 0;
    if (projectile.x < 0 || projectile.x > STAGE_WIDTH) projectile.life = 0;
  }
  combat.projectiles = combat.projectiles.filter((p) => p.life > 0);
}

export function updateEffects(combat) {
  for (const particle of combat.particles) {
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vy += 0.25;
    particle.life -= 1;
    if (particle.y > GROUND_Y) {
      particle.y = GROUND_Y;
      particle.vy *= -0.4;
    }
  }
  combat.particles = combat.particles.filter((p) => p.life > 0);
  for (const floater of combat.floaters) {
    floater.y -= 1.2;
    floater.life -= 1;
  }
  combat.floaters = combat.floaters.filter((f) => f.life > 0);
  if (combat.shake > 0) combat.shake = Math.max(0, combat.shake - 0.6);
}
