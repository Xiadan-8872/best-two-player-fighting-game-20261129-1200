// Ember Clash — boot and the one loop. The simulation advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one); the renderer paints what is there.
// Screens: title (with an AI-vs-AI demo fight behind it), fight, paused, winner.
//
// ?seed=N fixes the demo and AI randomness. ?shot=clash|special|air|ko (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createMatch, stepDemo, stepMatch, PHASE_MATCH_END } from './match.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FIGHT, SCREEN_PAUSED, SCREEN_TITLE, SCREEN_WINNER } from './render.js';
import { stageShot } from './shots.js';
import { setMuted, sfx } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function runShot(name) {
  const staged = stageShot(name, seed);
  let painted = 0;
  function paint() {
    renderer.draw(staged.match, staged.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  // The attract-mode demo: two AIs fight behind the title so the game is alive before
  // anyone presses a key.
  let demo = createMatch(seed, true);
  let match = createMatch(seed + 1);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // window.__game is the playtest hook: the screen, the match and its fighters, live.
  window.__game = { screen, match };

  function announce(message) {
    status.textContent = message;
  }

  function playEvents(events) {
    for (const event of events) {
      if (event === 'hit') sfx.hit();
      else if (event === 'block') sfx.block();
      else if (event === 'ko') sfx.ko();
      else if (event === 'bell') sfx.bell();
    }
  }

  function startMatch() {
    match = createMatch(seed + Math.floor(Math.random() * 100000));
    window.__game.match = match;
    screen = SCREEN_FIGHT;
    window.__game.screen = screen;
    accumulator = 0;
    sfx.select();
    announce('Round 1. Fight!');
  }

  function backToTitle() {
    demo = createMatch(seed, true);
    screen = SCREEN_TITLE;
    window.__game.screen = screen;
    announce('Ember Clash. Press Enter to fight.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      setMuted(!match.muted);
      match.muted = !match.muted;
    }
    if (actions & ACTION_RESTART) {
      if (screen === SCREEN_FIGHT || screen === SCREEN_PAUSED || screen === SCREEN_WINNER) {
        backToTitle();
      }
      return;
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_WINNER) startMatch();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_FIGHT;
        window.__game.screen = screen;
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_FIGHT) {
        screen = SCREEN_PAUSED;
        window.__game.screen = screen;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_FIGHT;
        window.__game.screen = screen;
        announce('Playing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        stepDemo(demo);
        accumulator -= STEP;
      }
      renderer.draw(demo, SCREEN_TITLE);
      return;
    }
    if (screen === SCREEN_FIGHT) {
      const intents = input.readIntents();
      while (accumulator >= STEP) {
        const events = stepMatch(match, intents.p1, intents.p2);
        playEvents(events);
        accumulator -= STEP;
        if (match.phase === PHASE_MATCH_END) {
          screen = SCREEN_WINNER;
          window.__game.screen = screen;
          announce(`${match.winner.name} wins the match. Press Enter for a rematch.`);
          break;
        }
      }
      renderer.draw(match, SCREEN_FIGHT);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      accumulator = 0;
      renderer.draw(match, SCREEN_PAUSED);
      return;
    }
    // SCREEN_WINNER: the fighters hold their poses; the match no longer steps.
    renderer.draw(match, SCREEN_WINNER);
  }

  // Leaving the tab pauses a running fight rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_FIGHT) {
      screen = SCREEN_PAUSED;
      window.__game.screen = screen;
      announce('Paused.');
    }
  });

  announce('Ember Clash. Press Enter to fight.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
