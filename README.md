# PRISM TIDE — The Chromatic Labyrinth

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yuyun56/prism-tide-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yuyun56/prism-tide-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A stained-glass maze game in five depths. Chart the map as you walk, spend
golden keys on barred gates, outrun the sentinel orbs that patrol the halls,
gather prism shards, and reach the glowing golden **EXIT** before par time
slips away. Every depth is procedurally generated from a seed — braided loops
mean a wrong turn costs time and maybe a heart, never the whole run.

![PRISM TIDE mid-run on Depth 3, the Ruby Undertow](screenshots/1-cover.jpg)

## How to play

- **Move** — WASD / arrow keys (hold to keep walking), click a direction, or swipe.
- **Dash** — Shift / Space: burst up to three halls, on a short cooldown. Handy for shaking a sentinel.
- **Reveal Pulse** — E: chart a wide ring of nearby halls on the minimap (3 per depth).
- **Pause** P · **Restart depth** R · **Mute** M.
- The chart (top right) fills in as you explore; the golden exit is always marked, and a compass chevron points to it when it is off-screen.
- Sentinels patrol between posts and chase when you come within sight. Caught means −1 ♥ and back to your checkpoint (set by keys and gates). Lose all hearts and the depth restarts.
- Score: shards ◆ 100, keys 150, gates 200, depth clear 1000 + par-time bonus. Each depth cleared restores a heart (max 5).

## The five depths

| Depth | Name | Size | Gates | Sentinels | Par |
|---|---|---|---|---|---|
| 1 | Amethyst Shallows | 15×11 | 1 | 1 | 0:45 |
| 2 | Emerald Current | 19×13 | 1 | 2 | 1:05 |
| 3 | Ruby Undertow | 23×15 | 2 | 3 | 1:30 |
| 4 | Sapphire Deep | 27×17 | 2 | 4 | 1:55 |
| 5 | The Golden Abyss | 31×19 | 3 | 5 | 2:25 |

Keys are always reachable before the gate they open — the generator proves it
with a breadth-first search before placing anything.

## Run it

Static files, no build step, no network, no libraries. Serve `game/` with any
static server, or use the bundled one (Node 22):

```sh
node serve.ts        # then open http://localhost:8080/
```

Optional URL parameters: `?seed=N` replays an exact labyrinth,
`?depth=D` starts at depth D, and `?shot=cover|title|deep|win` stages the
representative states used for the screenshots in `screenshots/`.

## Handing in (make.fun)

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the vendored library in
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout

- `game/index.html` + `game/style.css` — page, HUD, chart and tool panels.
- `game/src/maze-generator.js` — seeded braided-maze generation, gates/keys/shards/sentinel placement, BFS helpers.
- `game/src/sentinels.js` — patrol routes and chase behaviour.
- `game/src/renderer.js` — stained-glass board, exit beacon/compass, minimap chart.
- `game/src/input.js` — keyboard, mouse and swipe intents.
- `game/src/audio.js` — procedural WebAudio chimes (no sound files).
- `game/src/rng.js` — deterministic seeded PRNG.
- `game/src/game.js` — campaign state, movement, tools, scoring, frame loop.

## License

MIT — see [LICENSE](LICENSE).
