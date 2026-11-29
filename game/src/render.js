// Ember Clash — the renderer. One job: paint the match on the canvas. It draws the stage,
// both fighters limb by limb in their current pose, the HUD, particles, projectiles and
// announcements. It never changes the simulation; it only reads it.
import { GROUND_Y, HP_MAX, METER_MAX, STAGE_HEIGHT, STAGE_WIDTH } from './config.js';
import { PHASE_FIGHT, PHASE_INTRO, PHASE_MATCH_END, PHASE_ROUND_END, timerSeconds } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_FIGHT = 'fight';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WINNER = 'winner';

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const shownHp = new WeakMap();

  function displayedHp(fighter) {
    const shown = shownHp.get(fighter);
    if (shown === undefined) {
      shownHp.set(fighter, fighter.hp);
      return fighter.hp;
    }
    const next = shown + (fighter.hp - shown) * 0.12;
    shownHp.set(fighter, next);
    return next;
  }

  // ---- stage ---------------------------------------------------------------
  function drawStage(match) {
    const sky = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
    sky.addColorStop(0, '#1b1035');
    sky.addColorStop(0.45, '#4b2350');
    sky.addColorStop(0.72, '#a34a2e');
    sky.addColorStop(1, '#2a160f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    // Low ember sun.
    const sunX = 640;
    const sunY = 300;
    const sun = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
    sun.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
    sun.addColorStop(0.4, 'rgba(255, 150, 70, 0.55)');
    sun.addColorStop(1, 'rgba(255, 120, 50, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#ffd682';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
    ctx.fill();

    // Mountain silhouettes.
    ctx.fillStyle = '#241533';
    ctx.beginPath();
    ctx.moveTo(0, 470);
    ctx.lineTo(180, 330);
    ctx.lineTo(320, 430);
    ctx.lineTo(470, 300);
    ctx.lineTo(640, 440);
    ctx.lineTo(800, 320);
    ctx.lineTo(960, 440);
    ctx.lineTo(1120, 350);
    ctx.lineTo(1280, 450);
    ctx.lineTo(1280, 560);
    ctx.lineTo(0, 560);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1a0e26';
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(220, 420);
    ctx.lineTo(420, 510);
    ctx.lineTo(660, 400);
    ctx.lineTo(900, 510);
    ctx.lineTo(1100, 430);
    ctx.lineTo(1280, 500);
    ctx.lineTo(1280, 560);
    ctx.lineTo(0, 560);
    ctx.closePath();
    ctx.fill();

    // Arena platform.
    ctx.fillStyle = '#3a2a1e';
    ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, STAGE_HEIGHT - GROUND_Y);
    ctx.fillStyle = '#4a3626';
    ctx.fillRect(0, GROUND_Y, STAGE_WIDTH, 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i += 1) {
      const x = 80 + i * 140;
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 12);
      ctx.lineTo(x - 30, STAGE_HEIGHT);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 190, 90, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 2);
    ctx.lineTo(STAGE_WIDTH, GROUND_Y + 2);
    ctx.stroke();

    // Braziers at both ends, flames flickering with the frame clock.
    drawBrazier(70, match);
    drawBrazier(STAGE_WIDTH - 70, match);

    // Drifting embers.
    const t = match ? match.p1.animTime : 0;
    for (let i = 0; i < 26; i += 1) {
      const seed = i * 97.3;
      const x = (seed * 13.7 + t * 0.35) % STAGE_WIDTH;
      const y = GROUND_Y - 40 - ((seed * 7.1 + t * 0.9) % 420);
      const alpha = 0.25 + 0.35 * Math.abs(Math.sin(seed + t * 0.05));
      ctx.fillStyle = `rgba(255, ${140 + (i % 3) * 30}, 60, ${alpha})`;
      ctx.fillRect(x, y, 3, 3);
    }
  }

  function drawBrazier(x, match) {
    const t = match ? match.p1.animTime : 0;
    ctx.fillStyle = '#241a12';
    ctx.fillRect(x - 16, GROUND_Y - 52, 32, 52);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(x - 22, GROUND_Y - 60, 44, 12);
    const flick = Math.sin(t * 0.25 + x) * 4;
    const flame = ctx.createRadialGradient(x, GROUND_Y - 78, 2, x, GROUND_Y - 78, 34);
    flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    flame.addColorStop(0.5, 'rgba(255, 130, 40, 0.6)');
    flame.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.ellipse(x, GROUND_Y - 78 + flick * 0.3, 16, 26 + flick, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- fighters ------------------------------------------------------------
  // Every pose is built from the same joints: feet at the origin, facing +x after the
  // flip. h is the fighter's full height; the numbers below are fractions of h.
  function poseFor(fighter) {
    const h = fighter.height;
    const t = fighter.animTime;
    const pose = {
      lean: 0, crouch: 0, frontLeg: 0, backLeg: 0, frontLegBend: 0, backLegBend: 0,
      frontArm: 0, backArm: 0, frontArmReach: 0, backArmReach: 0, armRaise: 0,
      headTilt: 0, airborne: !fighter.onGround, ko: false, win: false,
    };
    // Arm angles are measured from straight up: 0 points at the sky, ~1.5 points forward
    // at the opponent. Guard and punch poses keep the fists in front of the body.
    const walkSwing = Math.sin(fighter.walkCycle * 0.35) * 0.35;
    const idleBob = Math.sin(t * 0.06) * 0.02;
    switch (fighter.state) {
      case 'idle':
        pose.lean = 0.04 + idleBob;
        pose.frontLeg = 0.12;
        pose.backLeg = -0.12;
        pose.frontArm = 1.15;
        pose.backArm = 0.85;
        break;
      case 'walk':
        pose.lean = 0.1;
        pose.frontLeg = walkSwing;
        pose.backLeg = -walkSwing;
        pose.frontLegBend = Math.max(0, -walkSwing) * 0.7;
        pose.backLegBend = Math.max(0, walkSwing) * 0.7;
        pose.frontArm = 1.15 - walkSwing * 0.4;
        pose.backArm = 0.85 + walkSwing * 0.4;
        break;
      case 'jump':
        pose.lean = 0.16;
        pose.frontLeg = 0.7;
        pose.frontLegBend = 0.9;
        pose.backLeg = -0.3;
        pose.backLegBend = 1.1;
        pose.frontArm = 1.35;
        pose.backArm = -0.6;
        break;
      case 'block':
        pose.lean = -0.08;
        pose.crouch = 0.06;
        pose.frontLeg = 0.35;
        pose.backLeg = -0.25;
        pose.frontArm = 1.25;
        pose.backArm = 1.05;
        pose.frontArmReach = 0.5;
        pose.backArmReach = 0.5;
        break;
      case 'hit':
        pose.lean = -0.3;
        pose.headTilt = -0.35;
        pose.frontLeg = 0.25;
        pose.backLeg = -0.3;
        pose.frontArm = -0.9;
        pose.backArm = -0.6;
        break;
      case 'ko':
        pose.ko = true;
        break;
      case 'win':
        pose.win = true;
        pose.lean = -0.05;
        pose.armRaise = 1;
        pose.frontArm = 0.12;
        break;
      case 'attack': {
        const attack = fighter.attack;
        if (attack) {
          const progress = attack.frame / (attack.move.startup + attack.move.active);
          if (attack.name === 'jab') {
            pose.lean = 0.22;
            pose.frontArm = 1.45;
            pose.frontArmReach = clamp(progress * 1.6, 0, 1) * 0.95;
            pose.backArm = 0.85;
          } else if (attack.name === 'kick') {
            pose.lean = -0.14;
            pose.frontLeg = clamp(progress * 1.8, 0, 1) * 1.35;
            pose.frontLegBend = 0.08;
            pose.backLeg = -0.35;
            pose.frontArm = -0.5;
            pose.backArm = 0.9;
          } else {
            // special: both palms forward, channelling the wave.
            pose.lean = 0.18;
            pose.frontArm = 1.4;
            pose.backArm = 1.25;
            pose.frontArmReach = 0.9;
            pose.backArmReach = 0.9;
          }
        }
        break;
      }
      default:
        break;
    }
    return pose;
  }

  function limb(fromX, fromY, angle, length, width, color) {
    const toX = fromX + Math.sin(angle) * length;
    const toY = fromY - Math.cos(angle) * length;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
    return { x: toX, y: toY };
  }

  function drawFighter(fighter) {
    const h = fighter.height;
    const c = fighter.colors;
    const pose = poseFor(fighter);
    const bulky = fighter.kind === 'boulder';
    const legLen = h * (bulky ? 0.42 : 0.46);
    const torsoLen = h * 0.3;
    const headR = h * (bulky ? 0.095 : 0.085);
    const legW = bulky ? 21 : 13;
    const armW = bulky ? 18 : 11;

    ctx.save();
    ctx.translate(fighter.x, fighter.y);
    // A soft shadow grounds the fighter (drawn before any KO rotation).
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 2, fighter.width * 0.75, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (pose.ko) {
      ctx.rotate(-fighter.facing * Math.PI * 0.48);
      ctx.translate(0, -h * 0.08);
    }
    ctx.scale(fighter.facing, 1);

    const hipY = -legLen * (1 - pose.crouch);
    const shoulderY = hipY - torsoLen;
    const leanShift = pose.lean * torsoLen;

    // Back leg, then torso, then front leg, so the front leg reads on top.
    const backKnee = limb(-6, 0, pose.backLeg + 0.15, legLen * 0.55, legW, c.dark);
    limb(backKnee.x, backKnee.y, pose.backLeg - pose.backLegBend * 0.5, legLen * 0.5, legW - 2, c.dark);
    // Torso: a tapered gi / rocky torso.
    ctx.fillStyle = c.primary;
    ctx.beginPath();
    ctx.moveTo(-fighter.width * 0.44, hipY + 6);
    ctx.quadraticCurveTo(-fighter.width * 0.52, (hipY + shoulderY) / 2, -fighter.width * 0.38 + leanShift, shoulderY);
    ctx.lineTo(fighter.width * 0.42 + leanShift, shoulderY);
    ctx.quadraticCurveTo(fighter.width * 0.54, (hipY + shoulderY) / 2, fighter.width * 0.46, hipY + 6);
    ctx.closePath();
    ctx.fill();
    // Belt / waist band.
    ctx.fillStyle = c.accent;
    ctx.fillRect(-fighter.width * 0.46, hipY - 4, fighter.width * 0.92, 8);
    // Chest emblem.
    ctx.fillStyle = c.secondary;
    ctx.beginPath();
    ctx.arc(leanShift * 0.5, shoulderY + torsoLen * 0.4, bulky ? 12 : 9, 0, Math.PI * 2);
    ctx.fill();

    // Front leg, drawn in the bright primary so a kick reads against the dark stage.
    const frontKnee = limb(8, 0, pose.frontLeg - 0.1, legLen * 0.55, legW, c.primary);
    limb(frontKnee.x, frontKnee.y, pose.frontLeg + pose.frontLegBend * 0.6, legLen * 0.5, legW - 2, c.primary);
    // Feet.
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.ellipse(backKnee.x * 0.4 - 8, -2, 12, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(frontKnee.x * 0.4 + 12, -2, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    const shoulderX = leanShift;
    // Back arm. The forearm bends up toward the face at guard, and straightens forward
    // when the arm reaches (block, special).
    const backElbow = limb(shoulderX - 4, shoulderY + 8, pose.backArm, torsoLen * 0.45, armW, c.dark);
    limb(backElbow.x, backElbow.y, pose.backArm - 0.4 + pose.backArmReach * 0.85, torsoLen * 0.45, armW - 2, c.skin);
    // Front arm: reach extends it forward for punches and specials.
    const armLen = torsoLen * 0.45 * (1 + pose.frontArmReach * 0.9);
    const frontElbow = limb(shoulderX + 6, shoulderY + 8, pose.frontArm, torsoLen * 0.42, armW, c.primary);
    const fist = limb(
      frontElbow.x, frontElbow.y,
      pose.frontArm - 0.45 + pose.frontArmReach * 0.75, armLen, armW - 2, c.skin,
    );
    // Fist.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(fist.x, fist.y, armW * 0.7, 0, Math.PI * 2);
    ctx.fill();
    if (fighter.state === 'attack' && fighter.attack && fighter.attack.name === 'special') {
      const glow = ctx.createRadialGradient(fist.x + 16, fist.y, 2, fist.x + 16, fist.y, 34);
      glow.addColorStop(0, 'rgba(255,255,255,0.95)');
      glow.addColorStop(0.4, c.accent);
      glow.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(fist.x + 16, fist.y, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head.
    const headX = shoulderX + leanShift * 0.4 + pose.headTilt * 20;
    const headY = shoulderY - headR - 4;
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    // Hair / helm.
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.arc(headX, headY - headR * 0.25, headR * 0.95, Math.PI, Math.PI * 2);
    ctx.fill();
    if (fighter.kind === 'kestrel') {
      // Headband tails streaming behind, drooping as they trail.
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      const wave = Math.sin(fighter.animTime * 0.15) * 8;
      ctx.beginPath();
      ctx.moveTo(headX - headR * 0.7, headY - headR * 0.4);
      ctx.quadraticCurveTo(headX - headR * 2.4, headY + headR * 0.4 + wave, headX - headR * 3.4, headY + headR * 1.3 + wave);
      ctx.stroke();
    } else {
      // Boulder's stone brow and shoulder plates.
      ctx.fillStyle = '#6b4630';
      ctx.fillRect(headX - headR, headY - headR * 0.7, headR * 2, headR * 0.45);
      ctx.fillStyle = c.secondary;
      ctx.beginPath();
      ctx.arc(shoulderX - fighter.width * 0.3, shoulderY + 6, 12, 0, Math.PI * 2);
      ctx.arc(shoulderX + fighter.width * 0.32, shoulderY + 6, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    // Eye.
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(headX + headR * 0.45, headY - headR * 0.1, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- effects ---------------------------------------------------------------
  function drawProjectiles(match) {
    for (const p of match.combat.projectiles) {
      const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 42);
      glow.addColorStop(0, 'rgba(255,255,255,0.95)');
      glow.addColorStop(0.35, p.color);
      glow.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7e0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fill();
      // Trail.
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - Math.sign(p.vx) * 46, p.y);
      ctx.lineTo(p.x - Math.sign(p.vx) * 12, p.y);
      ctx.stroke();
    }
  }

  function drawParticles(match) {
    ctx.lineCap = 'round';
    for (const particle of match.combat.particles) {
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      // Sparks are drawn as short streaks along their flight, with a white-hot core.
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = particle.color;
      ctx.lineWidth = Math.max(2, particle.size * 0.7);
      ctx.beginPath();
      ctx.moveTo(particle.x, particle.y);
      ctx.lineTo(particle.x - particle.vx * 1.6, particle.y - particle.vy * 1.6);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(particle.x, particle.y);
      ctx.lineTo(particle.x - particle.vx * 0.8, particle.y - particle.vy * 0.8);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloaters(match) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const floater of match.combat.floaters) {
      const alpha = clamp(floater.life / floater.maxLife, 0, 1);
      const size = floater.text === 'BLOCK' ? 20 : 28;
      ctx.font = `900 ${size}px system-ui, sans-serif`;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(floater.text, floater.x, floater.y);
      ctx.fillStyle = floater.color;
      ctx.fillText(floater.text, floater.x, floater.y);
    }
    ctx.globalAlpha = 1;
  }

  // ---- HUD -------------------------------------------------------------------
  function drawHealthBar(x, y, width, hp, shownHpValue, flip, color) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 3, y - 3, width + 6, 26);
    // Lost-health ghost, trailing behind the real bar.
    const ghostW = (width * clamp(shownHpValue, 0, HP_MAX)) / HP_MAX;
    const realW = (width * clamp(hp, 0, HP_MAX)) / HP_MAX;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    if (flip) ctx.fillRect(x + width - ghostW, y, ghostW, 20);
    else ctx.fillRect(x, y, ghostW, 20);
    const grad = ctx.createLinearGradient(x, y, x + width, y);
    if (flip) {
      grad.addColorStop(0, '#ff5a3c');
      grad.addColorStop(1, '#ffb03c');
    } else {
      grad.addColorStop(0, '#ffb03c');
      grad.addColorStop(1, '#ff5a3c');
    }
    ctx.fillStyle = hp <= 25 ? '#ff2e2e' : grad;
    if (flip) ctx.fillRect(x + width - realW, y, realW, 20);
    else ctx.fillRect(x, y, realW, 20);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, 20);
    ctx.restore();
  }

  function drawMeterBar(x, y, width, meter, flip, color) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, width + 4, 12);
    const fillW = (width * clamp(meter, 0, METER_MAX)) / METER_MAX;
    ctx.fillStyle = meter >= 50 ? color : '#3fa9f5';
    if (flip) ctx.fillRect(x + width - fillW, y, fillW, 8);
    else ctx.fillRect(x, y, fillW, 8);
    if (meter >= 50) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, width, 8);
    }
  }

  function drawPips(x, y, wins, color) {
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.arc(x + i * 24, y, 8, 0, Math.PI * 2);
      ctx.fillStyle = i < wins ? color : 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawHud(match) {
    const barW = 470;
    ctx.textBaseline = 'alphabetic';
    // Names.
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('P1 · KESTREL', 44, 34);
    ctx.textAlign = 'right';
    ctx.fillText('BOULDER · P2', STAGE_WIDTH - 44, 34);
    drawHealthBar(40, 44, barW, match.p1.hp, displayedHp(match.p1), false, match.p1.colors.primary);
    drawHealthBar(STAGE_WIDTH - 40 - barW, 44, barW, match.p2.hp, displayedHp(match.p2), true, match.p2.colors.primary);
    drawMeterBar(40, 74, barW, match.p1.meter, false, match.p1.colors.accent);
    drawMeterBar(STAGE_WIDTH - 40 - barW, 74, barW, match.p2.meter, true, match.p2.colors.accent);
    drawPips(52, 104, match.p1.wins, match.p1.colors.accent);
    drawPips(STAGE_WIDTH - 52 - 24, 104, match.p2.wins, match.p2.colors.accent);
    // Timer.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.moveTo(600, 36);
    ctx.lineTo(680, 36);
    ctx.lineTo(690, 62);
    ctx.lineTo(680, 88);
    ctx.lineTo(600, 88);
    ctx.lineTo(590, 62);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = timerSeconds(match) <= 10 ? '#ff5a3c' : '#ffffff';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(timerSeconds(match)), 640, 63);
    ctx.textBaseline = 'alphabetic';
    // Round label under the timer.
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(`ROUND ${match.round}`, 640, 112);
  }

  function drawAnnouncement(match) {
    let text = null;
    let scale = 1;
    let color = '#ffe066';
    if (match.phase === PHASE_INTRO) {
      text = match.announcement;
      scale = 1 + 0.25 * Math.max(0, 1 - match.phaseFrames / 20);
    } else if (match.phase === PHASE_FIGHT && match.phaseFrames < 40 && match.announcement === 'FIGHT!') {
      text = 'FIGHT!';
      scale = 1.3 - 0.3 * (match.phaseFrames / 40);
    } else if (match.phase === PHASE_ROUND_END) {
      text = match.announcement;
      color = match.announcement.startsWith('K.O.') ? '#ff5a3c' : '#ffe066';
      scale = 1 + 0.15 * Math.max(0, 1 - match.phaseFrames / 15);
    }
    if (!text) return;
    ctx.save();
    ctx.translate(STAGE_WIDTH / 2, 300);
    ctx.scale(scale, scale);
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(20,8,4,0.85)';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function drawWinner(match) {
    ctx.fillStyle = 'rgba(10,5,20,0.72)';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(20,8,4,0.9)';
    const text = `${match.winner.name} WINS!`;
    ctx.strokeText(text, 640, 300);
    ctx.fillStyle = match.winner.colors.accent;
    ctx.fillText(text, 640, 300);
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${match.winner.name} ${match.winner.title} takes the match ${match.winner.wins}–${match.winner === match.p1 ? match.p2.wins : match.p1.wins}`, 640, 390);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText('Press Enter for a rematch · R to restart', 640, 450);
    ctx.textBaseline = 'alphabetic';
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(12,6,24,0.62)';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 110px system-ui, sans-serif';
    ctx.lineWidth = 16;
    ctx.strokeStyle = 'rgba(20,8,4,0.9)';
    ctx.strokeText('EMBER CLASH', 640, 210);
    const titleGrad = ctx.createLinearGradient(0, 150, 0, 270);
    titleGrad.addColorStop(0, '#ffe066');
    titleGrad.addColorStop(1, '#ff7a3c');
    ctx.fillStyle = titleGrad;
    ctx.fillText('EMBER CLASH', 640, 210);
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KESTREL  ·  the Gale Duelist    —    BOULDER  ·  the Stone Brawler', 640, 300);
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText('PRESS ENTER TO FIGHT', 640, 380);
    ctx.font = '400 19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('P1 — A / D move · W jump · S block · F jab · G kick · H special', 640, 440);
    ctx.fillText('P2 — ← / → move · ↑ jump · ↓ block · J jab · K kick · L special', 640, 472);
    ctx.fillText('Best of 3 rounds · 60 seconds a round · P pauses · M mutes', 640, 512);
    ctx.fillText('An AI demo fight is playing behind this title.', 640, 560);
    ctx.textBaseline = 'alphabetic';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,5,20,0.66)';
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 72px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(20,8,4,0.9)';
    ctx.strokeText('PAUSED', 640, 330);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', 640, 330);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText('Press P to resume · R to restart', 640, 400);
    ctx.textBaseline = 'alphabetic';
  }

  function drawFooterHint() {
    ctx.font = '400 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('P pause · R restart · M mute · Enter start', 640, STAGE_HEIGHT - 12);
  }

  return {
    draw(match, screen) {
      ctx.save();
      // Screen shake: a small random offset while the combat state shakes.
      const shake = match.combat.shake;
      if (shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      }
      drawStage(match);
      drawFighter(match.p2);
      drawFighter(match.p1);
      drawProjectiles(match);
      drawParticles(match);
      drawFloaters(match);
      if (screen !== SCREEN_TITLE) {
        drawHud(match);
        drawAnnouncement(match);
        if (screen !== SCREEN_WINNER) drawFooterHint();
      }
      ctx.restore();
      if (screen === SCREEN_TITLE) drawTitle(match);
      if (screen === SCREEN_PAUSED) drawPaused();
      if (screen === SCREEN_WINNER || match.phase === PHASE_MATCH_END) drawWinner(match);
    },
  };
}
