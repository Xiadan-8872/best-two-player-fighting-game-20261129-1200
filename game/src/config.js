// Ember Clash — tuning constants: stage size, fighter stats and every move's frame data.
// One file, one job: nothing here knows about the canvas, the keyboard or the network.
export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const GROUND_Y = 622;
export const WALL_LEFT = 60;
export const WALL_RIGHT = STAGE_WIDTH - 60;

export const STEP = 1 / 60;
export const ROUND_SECONDS = 60;
export const ROUND_FRAMES = ROUND_SECONDS * 60;
export const ROUNDS_TO_WIN = 2;
export const HP_MAX = 100;
export const METER_MAX = 100;
export const SPECIAL_COST = 50;
export const BLOCK_CHIP = 1;

export const INTRO_FRAMES = 75;
export const ROUND_END_FRAMES = 100;
export const HITSTOP_JAB = 4;
export const HITSTOP_KICK = 6;
export const HITSTOP_SPECIAL = 8;

// Move table: startup / active / recovery in frames, damage, reach in px from the
// attacker's centre, hitstun and blockstun in frames, meter gained by the attacker.
export const MOVES = {
  jab: {
    startup: 4, active: 3, recovery: 7,
    damage: 5, range: 96, hitstun: 11, blockstun: 6,
    meterGain: 6, meterGainTaken: 3, push: 3.5, kind: 'jab',
  },
  kick: {
    startup: 8, active: 4, recovery: 13,
    damage: 9, range: 132, hitstun: 15, blockstun: 8,
    meterGain: 9, meterGainTaken: 4, push: 6, kind: 'kick',
  },
  special: {
    startup: 12, active: 2, recovery: 16,
    damage: 14, range: 70, hitstun: 18, blockstun: 10,
    meterGain: 0, meterGainTaken: 5, push: 8, kind: 'special',
  },
};

export const PROJECTILE_SPEED = 9.5;
export const PROJECTILE_DAMAGE = 14;
export const GRAVITY = 0.75;

// The two fighters. Kestrel is fast and light; Boulder is slow, tall and hits harder.
export const FIGHTERS = {
  kestrel: {
    id: 'kestrel',
    name: 'KESTREL',
    title: 'the Gale Duelist',
    height: 252,
    width: 62,
    walkSpeed: 4.4,
    jumpVelocity: -14.5,
    damageMult: 1.0,
    primary: '#2dd4a7',
    secondary: '#0e7d63',
    accent: '#ffe066',
    skin: '#f2c89b',
    dark: '#123f36',
  },
  boulder: {
    id: 'boulder',
    name: 'BOULDER',
    title: 'the Stone Brawler',
    height: 282,
    width: 86,
    walkSpeed: 2.9,
    jumpVelocity: -12.5,
    damageMult: 1.25,
    primary: '#e07840',
    secondary: '#8a3d1c',
    accent: '#ffd166',
    skin: '#c9a184',
    dark: '#3d2417',
  },
};

export const START_X = { p1: 430, p2: 850 };
