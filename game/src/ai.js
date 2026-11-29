// Ember Clash — the AI brain. One job: decide what a computer-controlled fighter does this
// frame, from the distance to its opponent and its own meter. Used for the title screen's
// attract-mode demo; the same intents a human keyboard produces, so the demo plays by the
// same rules as a real fight.
const BLANK = { left: false, right: false, jump: false, block: false, jab: false, kick: false, special: false };

function blankIntent() {
  return { ...BLANK };
}

export function decideAiIntent(self, opponent, rng, match) {
  const intent = blankIntent();
  if (self.state === 'ko' || self.state === 'win' || self.state === 'hit' || self.state === 'attack') {
    return intent;
  }
  const distance = Math.abs(opponent.x - self.x);
  const toward = opponent.x > self.x ? 'right' : 'left';
  const away = toward === 'right' ? 'left' : 'right';
  const roll = rng.next();

  // Keep some space after being pushed to a wall, and never walk off the stage edge.
  if (distance > 420) {
    intent[toward] = true;
    if (roll < 0.06) intent.jump = true;
    return intent;
  }

  if (distance > 150) {
    // Closing in: walk toward the opponent, sometimes hop in with a jump.
    intent[toward] = true;
    if (roll < 0.05) intent.jump = true;
    if (roll > 0.93 && self.meter >= 50) intent.special = true;
    return intent;
  }

  // In range: read the opponent and pick a move.
  if (opponent.state === 'attack' && roll < 0.35) {
    intent.block = true;
    return intent;
  }
  if (self.meter >= 50 && roll < 0.22) {
    intent.special = true;
    return intent;
  }
  if (roll < 0.12) {
    intent[away] = true;
    return intent;
  }
  if (roll < 0.2) {
    intent.jump = true;
    intent.kick = true;
    return intent;
  }
  if (distance < 105) {
    intent.jab = true;
  } else {
    intent.kick = true;
  }
  return intent;
}
