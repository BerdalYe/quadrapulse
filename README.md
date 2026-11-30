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
| `npm run solve` | Runs the bot on every level and records a winning input sequence (`*.solution.json`) |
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
| Level | Difficulty | Length | Modes |
|---|---|---|---|
| Neon Meadow | Easy | 1:13 | cube, ship, ball, slow cube (0.5x) |
| Circuit Breaker | Normal | 1:16 | cube, UFO, fast cube (2x), wave, robot, mini ball, ship with gravity portals |
| Voltage Spire | Hard | 1:18 | fast cube, ship, spider, mini wave, dual cube, swing, mirrored 3x cube, robot, 4x ship, 3x ball |

Each level is a JSON file in `src/levels/data/`. Mode switches and colour changes land on the drops of the generated song, and obstacles are placed on beats.

### Editor
Main menu → **🛠 Editor**. Pick a category (Blocks, Hazards, Orbs, Pads, Portals, Triggers), click or drag to place on the 30-unit grid, and use **✎ Edit** to change an object's properties: groups, trigger colour, duration, target group, move offset, easing, opacity, and dash angle.
* **▶ Test** plays from the start. **▶ Test here** starts from the left edge of the view, with the mode and speed you set in **⚙ Level**.
* **💾 Save** stores the level in your browser (it appears in level select). **⬇ JSON / ⬆ JSON** export and import level files.
* Yellow lines mark beats, and speed portals are taken into account. Shortcuts: **R** rotate, **1–4** tools, **Ctrl+Z** undo, arrows/WASD scroll, mouse wheel scroll, Ctrl+wheel or pinch to zoom, right-drag to pan.

### Your own music
In level select, press **♪ Song** on any level and pick an .mp3 or .ogg. Set its **BPM** (drives the beat pulse) and **offset** (song time when the level starts). The file stays on your device (IndexedDB).

### Settings and saves
Music and SFX volume, show FPS, show hitboxes, particles, and cube spin (90° per jump, or ≈180° like GD). Progress, icons and settings are saved in localStorage. **Export / Import save** in Settings moves them between devices.

## Under the hood
* `docs/RESEARCH.md`: the GD 2.2 physics research (speeds, gravity, every mode, orb, pad, portal, hitboxes) with sources.
* `docs/PLAN.md`: tech stack choice, folder structure and milestones.
* `src/engine/`: deterministic 240 Hz physics (`sim.ts`), the object table, and the bot (`solver.ts`). There is no DOM in this folder. The browser, Vitest and the bot all run the same code.
* Rendering only interpolates between the last two physics states, so the game plays identically at 60 Hz, 144 Hz or with frame drops (tested in `tests/loop.test.ts`).
* **Beatability proof:** `tests/bot.test.ts` replays the recorded winning inputs for each level. It checks that every portal is passed and that each run lasts 60–90 s. It also re-solves every level from scratch, with input changes allowed at most 30 times per second, so it never relies on frame-perfect timing.

## Credits
Everything here (code, procedural art, generated music) is original to this project. QuadraPulse is a fan-made homage to the *genre* and is not affiliated with RobTop Games or Geometry Dash.
