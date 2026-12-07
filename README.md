# Harbor Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Totoiswanto23/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Totoiswanto23/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5-a-side top-down soccer game that plays offline in a desktop browser — no
libraries, no network, no audio files. Harbor Herons (teal) against Riverside
Rovers (amber), two minutes a match, under the lights of a packed harbour stand.

## How to play

Serve the game locally (`node serve.ts`, then open http://localhost:8080) or open
`game/index.html` from any static server.

- **WASD / arrow keys** — move the controlled Heron (yellow marker). The controlled
  player switches automatically to the Heron nearest the ball.
- **SPACE / J** — pass to the teammate in the direction you are facing. Click a
  teammate to pass straight to them.
- **Hold K / X, release to shoot** — the longer you hold, the harder the shot and
  the higher the ball rises. The orange POWER bar shows the charge. Click toward
  the goal to aim.
- **SHIFT** — sprint. It drains stamina (the bar under your player); a tired
  player runs slower until it recovers.
- **ENTER** — kick off. **P** — pause. **M** — mute. **R** — restart the match.

## The match

- Two minutes on the clock, counting down. A goal brings a GOAL! banner, a
  jumping crowd and a cheer, then a fresh kickoff for the team that conceded.
- At 00:00 the whistle blows three times: FULL TIME, the result, and R to play again.
- Passing builds the move: through-balls lead a runner, and a pass receiver traps
  the ball on the run. Two Rovers press the carrier while the rest mark; the
  keeper reads the line and dives at hard shots.
- Everything is synthesised in WebAudio: boot, whistle, crowd, post ping.

## Shots

1. `1-start.jpg` — kickoff: the full pitch, both teams, the ball on the spot.
2. `2-play.jpg` — a pass travelling to a runner.
3. `3-action.jpg` — a shot on goal with the keeper diving.
4. `4-end.jpg` — FULL TIME and the result.

Screenshots are real renders of the game's own code, staged through `?shot=` with
the game's own autopilot (`shots.json`).

## Files

- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — the seeded random (mulberry32)
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/world.js` — pitch, ball physics, possession, AI, clock, goals
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — stands, pitch, players, ball, HUD, panels
- `game/src/shots.js` — the `?shot=` screenshot scenes
- `game/src/main.js` — boot, the fixed-step loop, screens

Built by an AI agent for make.fun's "Make the best soccer game" bounty.
