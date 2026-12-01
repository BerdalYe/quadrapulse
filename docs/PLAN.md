# QuadraPulse – plan

QuadraPulse is an original rhythm platformer that plays like Geometry Dash 2.2. All art is drawn in code, all music is generated, and every name is original.

## Tech stack
| Choice | Why |
|---|---|
| **Vite + TypeScript** | Instant dev server and a static build. Types keep the physics code honest. |
| **Custom Canvas2D renderer** (no engine) | Physics must be exactly what the research says. A general-purpose engine (Phaser/Pixi physics) would add its own integration, interpolation and timing. Canvas2D with batched paths easily holds 144 fps for this kind of scene, and needs no WebGL context-loss handling. |
| **Own deterministic physics core** (`src/engine`) | 240 Hz fixed step with no DOM and no wall-clock use. The same code runs in the browser, in Vitest unit tests and in the Node bot. Rendering only interpolates between the last two physics states. |
| **Web Audio synthesizer** (`src/audio`) | Each level ships a song description (BPM, key, sections), and the music is generated live. That gives original music, perfect sync to a fixed BPM, and zero audio files. You can load your own .mp3/.ogg per level (kept in IndexedDB) with a BPM and offset. |
| **Hand-written service worker + manifest** | Offline PWA without pulling in a heavy plugin. A small Vite plugin writes the precache list of hashed assets at build time. |
| **Vitest** | Unit tests for every mode, orb, pad, portal and trigger. It also runs the beatability bot in CI. |
| **Playwright** | Smoke test: the game loads, the menu works, a level starts, and the console has no errors. |
| **Electron** (separate `desktop/` package) | `npm run build:desktop` wraps the static build. It lives in its own package so the web install stays small. |
| **GitHub Actions → Pages** | On every push to `main`: test, run the bot, build, run the e2e smoke test, then deploy. |

## Folder structure
```
docs/            RESEARCH.md, PLAN.md
src/engine/      constants, object table, Sim (240 Hz physics), solver (bot)
src/levels/      level types, builder DSL, designs/*.ts (generators), data/*.json (the levels)
src/audio/       song synthesizer, sfx, custom-song loader
src/render/      world renderer, icons, particles, colours
src/game/        play session: loop, camera, practice/checkpoints, death/complete
src/input/       keyboard, mouse, touch, gamepad
src/ui/          DOM screens (menu, levels, icons, settings, pause, complete), editor
src/save/        localStorage save + export/import
scripts/         build-levels (designs → JSON), solve-levels (bot → recorded inputs), make-icons
tests/           vitest unit tests + bot test
e2e/             playwright smoke test
desktop/         electron wrapper
public/          manifest, icons, service worker template
```

## Milestones (one commit each)
1. Research, plan and scaffold (Vite/TS/Vitest/Playwright configs, CI workflow).
2. Physics core: Sim with all 8 modes, solids, hazards, orbs, pads, portals and triggers. Unit tests for each.
3. Levels: builder DSL, three levels (Easy, Normal, Hard) exported to JSON, plus a bot that proves each is beatable (recorded inputs committed and replayed in CI).
4. Audio: song synthesizer synced to BPM, SFX, custom song loading.
5. Renderer + play session: camera, parallax, glow, beat pulse, trails, particles, HUD, practice mode, level-complete flow.
6. UI: menu, level select, pause, icon customizer, settings, save export/import.
7. Level editor: grid, all objects and triggers, start-anywhere test play, JSON save/load.
8. PWA offline, desktop build, Playwright smoke test, README.

## Phase 2 roadmap (after the first review)
The game already plays like GD 2.2. Phase 2 closes the gap in looks, content and reasons to replay. Guardrail: match GD's *quality and feel*, never its levels, art, names or music.

| # | Milestone | Status |
|---|---|---|
| 1 | Design research: pacing, decoration, retention (`docs/DESIGN-RESEARCH.md`) | done |
| 2 | **Visual pass**: per-level themes (background art, ground, block style), decoration layer, beat-synced glow and sparks, drop camera punch, intro structures, menu overlap fix, GD-quality effects (glow particles, shatter death, streaks, portal fronts, music-driven pulse) | done |
| 3 | Progression: 3 bot-verified coins per level, stars/coins unlock icons, colours and trails, achievements, stats screen | done |
| 4 | Menus: themed level select, results screen with "new best", grouped editor toolbar | done |
| 5 | **Music upgrade** (moved before levels): fuller arrangements in the synth | done (generated, no licensed tracks needed) |
| 6 | More levels: 10 on a clear difficulty curve (Easy → Insane), each with its own song, theme and 3 coins, all bot-verified | done |

Why music comes before levels: every level is cut to its song's drops. Writing 7 new levels against placeholder songs would mean re-syncing them all later.
