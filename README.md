# Tidehollow — survive the mangrove tide

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/xfreehome/survival-game-01/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/xfreehome/survival-game-01/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A top-down 2D survival game built for the [make.fun](https://make.fun) competition **"Make the best survival game"**. You are a castaway on a mangrove tidal island. Survive **5 nights** — rescue comes at the dawn of day 6.

## How to play

- **Move** — WASD / arrow keys, or click a spot to walk there
- **Gather** — `E` near driftwood, mangrove trees, berry bushes, fish pools and stones
- **Fight** — `Space` swings your paddle at the tide-wolves
- **Build** — `B` (or `Q`) opens the build menu: campfire (wolves keep away from its light), stilt shelter (restores health at night), spike wall (hurts wolves)
- **Eat** — `1` berries, `2` fish (or click the inventory slots)
- **Torch** — `3` crafts a torch from wood, `4` lights it
- **Pause** — `P` / `Esc`; **mute** — `M`

Health falls to wolf bites and to starvation when hunger hits zero. Hunger drains through the day, so keep gathering berries and fish. At night the tide rises and tide-wolves emerge from the dark water — stay inside your campfire's light.

## The game

- Day/night cycle in four phases (dawn / day / dusk / night) with a visible tint, sun and moon, fireflies and torch glow after dark
- A mangrove island with shore, driftwood, berry bushes, fish pools and choppable mangrove trees, all placed by a seeded generator
- Wolves that grow more numerous and faster every night, and circle campfire light instead of entering it
- Score from nights survived, things gathered, things built and wolves driven off
- Synthesised WebAudio only — chop, pickup, build, howl, hurt, win/lose jingles and a quiet ambience; no audio files
- All art drawn on canvas; no images, no libraries, no network

## Run it

```sh
node serve.ts        # then open http://localhost:8080
node test/test.mjs   # headless logic tests
```

Screenshots are staged with `?shot=cover|title|night|survived&seed=1` — each one plays the real rules forward with an autopilot, so the same seed always gives the same frame. `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
