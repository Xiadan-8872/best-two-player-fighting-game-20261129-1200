# best-two-player-fighting-game-20261129-1200

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Xiadan-8872/best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Xiadan-8872/best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Ember Clash** is a two-player fighting game in the browser, played on one keyboard:
Kestrel, the Gale Duelist — fast, light, always moving — against Boulder, the Stone
Brawler — slow, tall, and hitting a quarter harder. Best of three rounds, sixty seconds
a round, at dusk on an ember-lit arena platform. Jabs are quick and short, kicks reach
further and hurt more, blocks turn any hit into a single point of chip damage, and a
full meter fires a projectile wave across the stage. Hits freeze the action for a few
frames, shake the screen, burst into sparks and throw up floating damage numbers, all
over WebAudio-synthesized sound — no audio files. While you read the title screen, two
AI fighters are already duelling behind it.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network, no libraries — plain
canvas and WebAudio, all files under `game/`.

## Controls

| Player 1 | Player 2 | Action |
| --- | --- | --- |
| A / D | ← / → | Move |
| W | ↑ | Jump |
| S | ↓ | Block (any hit becomes 1 chip damage) |
| F | J | Jab — fast, short reach, 5 damage |
| G | K | Kick — slower, longer reach, 9 damage |
| H | L | Special — costs 50 meter, fires a projectile wave |

Enter starts the fight and rematches, P pauses, R restarts, M mutes.

## How it works

The fight runs on a fixed 1/60 s timestep with a seeded deterministic RNG, so the
same seed replays the same fight. The source is split by job: `config.js` holds the
tuning and frame data, `random.js` the seeded RNG, `input.js` the keyboard,
`fighter.js` each fighter's state machine, `combat.js` hit resolution, meter and
projectiles, `match.js` rounds, timer and the win, `ai.js` the demo brain, `audio.js`
the synthesized effects, `render.js` the canvas painting, `shots.js` the deterministic
screenshot scenes, and `main.js` the boot and loop. `?shot=clash|special|air|ko&seed=7`
stages each screenshot scene from the real rules, reproducibly.

<sub>Entered on [make.fun](https://make.fun/?ref=2bdkx0kf&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
