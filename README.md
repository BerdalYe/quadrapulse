# QuadraPulse

An original rhythm platformer for the browser, built to play and feel like Geometry Dash 2.2: the same speeds, jump arcs, hitboxes and game modes. The name, art, levels and music are all original. Everything is drawn in code, and the music is generated live with the Web Audio API.

**Play:** https://berdalye.github.io/quadrapulse/ (deployed by GitHub Actions on every push to `main`)

## Run it

```bash
npm install
npm run dev          # dev server at http://localhost:5173
npm run build        # static build in dist/ (typecheck + vite build + service worker)
npm run preview      # serve dist/ at http://localhost:4173
```

| Command | What it does |
|---|---|
| `npm test` | Vitest: physics unit tests, 60/144 Hz determinism test, and the **beatability bot** for every level |
| `npm run test:e2e` | Playwright smoke test against `npm run preview` (run `npm run build` first). Covers menus, keyboard/touch/gamepad, pause, editor, level complete, offline PWA, and zero console errors |
| `npm run levels` | Regenerates `src/levels/data/*.json` from the level designs in `src/levels/designs/` |
| `npm run solve` | Runs the bot on every level and records two winning input sequences (`*.solution.json`): a plain run and one that collects all 3 coins |
| `npm run build:desktop` | Builds the web app, then wraps it with Electron (`desktop/release/`: AppImage on Linux, portable .exe on Windows, .dmg on macOS) |
| `npm run icons` | Re-renders the PWA PNG icons from `public/icons/icon.svg` |

### Deploy
`.github/workflows/deploy.yml` runs the tests and the bot, builds the game, runs the Playwright smoke test, then publishes `dist/` to GitHub Pages. You only need to do one thing, once: **Settings → Pages → Build and deployment → Source: GitHub Actions.** The build uses relative paths, so it works under any sub-path, from `file://` and inside Electron.

### Install / offline
Open the site and use your browser's *Install app* option (or *Add to Home Screen* on a phone). A service worker caches every file of the build, so the game works fully offline after the first visit.

## How to play
| Action | Keys |
|---|---|
| Jump / fly / flip | **Space**, **↑**, **W**, left mouse button, tap anywhere, or gamepad **A/B/X/Y**, D-pad up, triggers |
| Pause | **Esc** / **P** / gamepad **Start** / the ❚❚ button |
| Practice checkpoints | **Z** place, **X** remove (gamepad **RB / LB**, or the on-screen ◆ / ✕ buttons) |
| Restart | **R** (gamepad **Back**) |

Holding the jump button keeps jumping every time you land, just like the real game.

### Levels
Ten main levels on a rising difficulty curve. Each one has its own generated song, a visual theme and **3 coins** on riskier routes. Mode switches and colour changes land on the drops of its song.

| # | Level | Difficulty | ★ | Theme | Modes |
|---|---|---|---|---|---|
| 1 | Neon Meadow | Easy | 2 | meadow | cube, ship, ball, slow cube |
| 2 | Sky Lanterns | Easy | 3 | sunset | cube, ship tunnel, UFO |
| 3 | Circuit Breaker | Normal | 4 | circuit | cube, UFO, 2x cube, wave, robot, mini ball, ship + gravity portals |
| 4 | Tidal Drift | Normal | 5 | deep water | cube, ball, wave, toothy ship tunnel |
| 5 | Afterglow Run | Hard | 6 | sunset | robot, swing, mini cube, UFO tunnel |
| 6 | Voltage Spire | Hard | 7 | spires | 2x cube, ship, spider, mini wave, dual, swing, mirror, robot, 4x ship, 3x ball |
| 7 | Gridlock | Harder | 8 | neon grid | 2x cube, dual, wave, spider, robot, 3x ship tunnel |
| 8 | Prism Engine | Harder | 8 | classic | 2x cube, ship tunnel, ball, robot, mini wave, 3x swing |
| 9 | Midnight Overdrive | Insane | 9 | deep water | 3x cube, 2x wave, half-beat spider, 3x ship, dual, 3x ball |
| 10 | Final Frequency | Insane | 10 | neon grid | every mode, 3x ship/wave/swing, mirrored mini cube |

Each level is a JSON file in `src/levels/data/`, generated from `src/levels/designs/`. The order of the curve is in `data/order.json`.

### Progression
* **Stars** are awarded the first time you complete a level in normal mode. **Coins** only count when you finish the run. Coins you already own show up as ghosts.
* Stars, coins and **20 achievements** unlock cosmetics in the **Icon kit**: 12 cube designs, 20 colours, 5 trail styles (Ribbon, Sparks, Spectrum, Ember, Pixels) and 4 death effects (Shatter, Nova, Pixel burst, Vortex).
* There is also a **Stats** screen. Dying past your best shows a **NEW BEST** popup, and the results screen counts up your attempts, jumps and time, and shows any new coins and stars.

### Editor
Main menu → **Editor**. Pick a category (Blocks, Hazards, Orbs, Pads, Portals, Triggers, Deco), then click or drag to place on the 30-unit grid. Use **✎ Edit** to change an object's properties:
* groups and dash angle
* trigger settings: colour, duration, target group, move offset, rotation and pivot, easing, opacity, shake strength, zoom, spawn delay, toggle on/off, and "spawn-triggered"
* teleport destination

The triggers are Color, Move, Pulse, Alpha, Toggle, Spawn, Stop, Rotate, Shake and Zoom.
* **▶ Test** plays from the start. **▶ Test here** starts from the left edge of the view, with the mode and speed you set in **⚙ Level**.
* **💾 Save** stores the level in your browser (it appears in level select). **⬇ JSON / ⬆ JSON** export and import level files.
* Yellow lines mark beats, and speed portals are taken into account. Shortcuts: **R** rotate, **1–4** tools, **Ctrl+Z** undo, arrows/WASD scroll, mouse wheel scroll, Ctrl+wheel or pinch to zoom, right-drag to pan.

### Your own music
In level select, press **♪ Song** on any level and pick an .mp3 or .ogg. Set its **BPM** (drives the beat pulse) and **offset** (song time when the level starts). The file stays on your device (IndexedDB).

### Settings and saves
* **Display:** music and SFX volume, show FPS, show hitboxes, particles, low detail, percentage decimals, hide attempt text, disable screen shake, death effect.
* **Practice:** auto-checkpoints, hide practice buttons.
* **Audio and feel:** a global music offset (ms) and cube spin (90° per jump, or ≈180° like GD). Progress, icons and settings are saved in localStorage. **Export / Import save** in Settings moves them between devices.

## Under the hood
* `docs/RESEARCH.md`: the GD 2.2 physics research (speeds, gravity, every mode, orb, pad, portal, hitboxes) with sources.
* `docs/PLAN.md`: tech stack choice, folder structure and milestones.
* `docs/GAP-ANALYSIS.md`: what Geometry Dash has that QuadraPulse doesn't yet (looks, menus, settings, triggers, objects), from studying reference screenshots and the wiki's lists.
* `src/engine/`: deterministic 240 Hz physics (`sim.ts`), the object table, and the bot (`solver.ts`). There is no DOM in this folder. The browser, Vitest and the bot all run the same code.
* Rendering only interpolates between the last two physics states, so the game plays identically at 60 Hz, 144 Hz or with frame drops (tested in `tests/loop.test.ts`).
* **Beatability proof:** `tests/bot.test.ts` covers every level:
  * It replays the recorded winning inputs, checks that every portal is passed, and checks that the run lasts 60–90 s.
  * It replays a second recorded run that **collects all 3 coins**.
  * It re-solves the level from scratch with input changes allowed at most 30 times per second, so no level relies on frame-perfect timing.
* **Music:** each song is arranged live per section:
  * builds: snare rolls, risers, filter sweeps and a pre-drop gap;
  * drops: supersaw hooks, chord stabs, reese bass and sidechain pumping;
  * breaks: reverb and delay.
* **Effects:** additive glow particles, icon shatter on death, streak trails, ship exhaust and portal particles. Portals have a front half, so you fly through them. Pulses follow the music's loudness.

## Credits
Everything here (code, procedural art, generated music) is original to this project. QuadraPulse is a fan-made homage to the *genre* and is not affiliated with RobTop Games or Geometry Dash.
