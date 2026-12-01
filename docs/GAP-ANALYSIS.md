# Gap analysis vs. Geometry Dash 2.2

Sources studied:
* the 11 official Steam screenshots;
* the Google Play and App Store screenshots;
* menu and editor screenshots and the trigger/settings lists from the Geometry Dash wiki, read through its public API.

The reference images stay outside the repo. Nothing from RobTop's files is used. This file only records **what kinds of things exist** so our original versions can cover them.

## Look and feel (what the screenshots show)
| GD | QuadraPulse now | Plan |
|---|---|---|
| Solid textured blocks, thick saturated neon outlines | done (visual rework) | — |
| Liquid floors, props, chains, torches in the mid-ground | partly (lava/water floors, auto props) | more prop kinds per theme |
| Dense level **structures**: platforms over pits, overhangs, hanging blocks | platform hops over spike pits, overhangs with hanging spikes, orbiting saws, drop-in structures | done (first pass) |
| Menus: chunky outlined display font, gold-gradient titles | done (Lilita One, OFL) | — |
| Big square **tile buttons** (icon above label) | done (original SVG icons) | — |
| Framed panels with decorated corners | done (own corner motif) | — |
| Back arrow top-left on every screen | done | — |
| Pause: stacked green pill buttons, volume sliders, progress bars | done | — |
| Main menu: three big buttons (customise / play / create) + row of small round buttons | done | — |

## Settings (from the wiki's settings list), cheap and useful ones first
| Setting | Status |
|---|---|
| Show FPS, show hitboxes, low detail | have |
| Percentage decimals | done |
| Hide attempts text | done |
| Hide practice buttons | done |
| Disable shake | done |
| Enable death effect (toggle) | done |
| Auto-checkpoints (practice) | done |
| Music offset (ms) | done (global, on top of the per-song offset) |
| Quick keys, borderless/fullscreen, v-sync, unlock FPS | browser handles fullscreen/v-sync; later |

## Triggers (from the wiki's trigger list)
Done: **Color, Move, Pulse, Alpha, Toggle, Spawn** (with spawn-only triggers), **Stop, Rotate, Shake, Zoom**. The levels use them for drop shakes and zooms, orbiting saws and reveals. Remaining, ranked by value:
1. **Scale**, **Follow**, **Follow player Y**
2. **Camera offset**, **Camera rotate**
3. **Collision / Touch / Count / Pickup / Counter** (logic, mostly for platformer levels)
4. Shader effects (**Shockwave, Glitch, Chromatic, Grayscale, Pixelate, Radial blur...**), **Song / SFX**, **Time warp**, **Teleport**

## Gameplay objects
We have the full core set: all 8 modes, spikes, blocks, slabs, saws, all orbs and pads, gravity/size/mirror/dual/speed portals and coins. Missing:
* **slopes**
* half-block and edge spikes
* collectibles beyond coins (keys and similar)

Teleport portals and the green gravity-toggle portal are done.

Practice mode now has its own calm song that keeps playing across deaths.
