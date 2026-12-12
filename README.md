# paper-tide-post

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/akhsma/paper-tide-post/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/akhsma/paper-tide-post/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**PAPER TIDE POST — outrun the rotating sluice gates: 5 canal mazes, 12 letters, a self-inking map, every run timed against par.** A bright riso-print courier maze: cream paper, teal canals, coral postboxes, thick ink outlines. You are the canal post courier. Collect every letter in each of the 5 seeded canal mazes (15×11 up to 23×15) to unlock the exit postbox, while sluice gates A and B take turns swinging open and shut on an 8-second bell cycle — shortcuts appear, then seal. Heron sentries patrol fixed loops; a bump sends you back to your last checkpoint and adds +5 seconds. Your map inks in cell by cell as you explore, the clock runs against a per-level par, every step is counted, and a full run earns an S/A/B/C grade. Deterministic seeded mazes, patrolling herons, pause/restart/level-select, a how-to-play panel, and synthesized WebAudio blips and bells — no assets, no network, plays offline.

## Controls

- **WASD / arrow keys** — glide cell to cell through the canal
- **Mouse click** a canal cell — pathfind-walk there (respecting the gates as they stand)
- **Space** — wait a beat (let a heron pass or a gate flip); also confirms on menus
- **P / Esc** — pause · **R** — restart level · **M** — mute · **H** — how to play

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Node 22, standard library only, no build step: `game/` is plain static files (HTML + ES modules) that play offline in desktop Chrome. `node main.ts` with `MAKEFUN_OUTPUT_DIR` set writes the make.fun dossier; `node tests.mjs` runs the rule tests.
