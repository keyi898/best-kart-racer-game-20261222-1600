# Ember Cove Kart Club — Sunset Grand Prix

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/keyi898/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/keyi898/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original kart racer for the browser: eight karts on a sunset coastal
circuit, three laps, drift-boost, item crates and one sandy shortcut.
Every sprite, sound and name is hand-made in code — no image or audio files,
no libraries, no network requests.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

- **Drive:** WASD or arrow keys (mouse: hold the left/right side to steer)
- **Drift:** hold **Shift** while steering at speed; release for a boost.
  A full charge gives the big one — watch the sparks turn gold.
- **Item:** **Space** or click the middle of the screen
- **Pause:** P · **Restart:** R · **Mute:** M

## The race

You are **Pip** of Ember Works, starting at the back of an eight-kart grid
against Zara, Milo, Juniper, Theo, Cleo, Bram and Suki. The Ember Cove
circuit climbs past the grandstand, sweeps around the lighthouse point,
dives to the harbour, tightens into a drift hairpin, runs the palm grove
and the sea wall, then bends home under the gantry.

- **Item crates** float in rows of five. Leaders draw defence (Bubble
  Shield, Seaweed Slick); tail-enders draw comebacks (Turbo Pepper,
  Pepper Trio, Comet Star). Coconuts hurl ahead and spin a rival exactly
  once — unless a shield eats the hit.
- **Boost pads** glow on the fast straights.
- **The Shell Cove Cut** is a sandy inside line at the hairpin: it rumbles
  and caps your speed, but the brave line gains real ground.
- AI rivals follow a racing line, dodge each other, use their own items,
  and rubber-band only within fair bounds.
- HUD: position, lap counter, standings tower, minimap, speedometer,
  item slot, best lap, drift-charge meter.

## Structure

| File | Job |
| --- | --- |
| `game/index.html` | page shell |
| `game/css/style.css` | page styling |
| `game/src/track.js` | circuit layout, scenery placement, minimap outline |
| `game/src/sprites.js` | all painted art: karts, palms, grandstand, lighthouse… |
| `game/src/items.js` | item set and position-weighted draw |
| `game/src/audio.js` | WebAudio synth: engine, jingles, fanfare |
| `game/src/render.js` | pseudo-3D renderer, HUD, title/countdown/results |
| `game/src/main.js` | physics, AI, collisions, laps, input, screenshot states |
| `main.ts` | hand-in: copies `game/` + `screenshots/`, writes `dossier.json` |
| `serve.ts` | local static server |
| `shots.json` | screenshot recipes (`?shot=race|grid|item|finish`) |

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see `LICENSE`.
