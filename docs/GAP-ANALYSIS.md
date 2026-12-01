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
| Dense level **structures**: platforms over pits, overhangs, hanging blocks | mostly flat ground + obstacles | **rebuild levels around platforms** |
| Menus: chunky outlined display font, gold-gradient titles | system font | bundled OFL display font, gradient titles |
| Big square **tile buttons** (icon above label) in a grid | pill buttons with emoji | drawn SVG icons on tile buttons |
| Framed panels with decorated corners | plain dark panels | framed panels with our own corner motif |
| Back arrow top-left on every screen | "← Back" button at the bottom | round back arrow top-left |
| Pause: stacked green pill buttons, volume sliders, progress bars | similar | restyle |
| Main menu: three big buttons (customise / play / create) + row of small round buttons | one Play button + row | three-button layout + round buttons |

## Settings (from the wiki's settings list), cheap and useful ones first
| Setting | Status |
|---|---|
| Show FPS, show hitboxes, low detail | have |
| Percentage decimals | **add** |
| Hide attempts text | **add** |
| Hide practice buttons | **add** |
| Disable shake | **add** |
| Enable death effect (toggle) | **add** |
| Auto-checkpoints (practice) | **add** |
| Music offset (ms) | **add** (global, on top of the per-song offset) |
| Quick keys, borderless/fullscreen, v-sync, unlock FPS | browser handles fullscreen/v-sync; later |

## Triggers (from the wiki's trigger list)
We have **Color, Move, Pulse, Alpha**. The wiki lists about 50 more. Ranked by value:
1. **Toggle** (turn groups on/off), **Spawn** (fire another group's triggers after a delay), **Stop**
2. **Rotate**, **Scale**, **Follow**, **Follow player Y**
3. **Shake**, **Zoom / camera offset**, **Camera rotate**
4. **Collision / Touch / Count / Pickup / Counter** (logic, mostly for platformer levels)
5. Shader effects (**Shockwave, Glitch, Chromatic, Grayscale, Pixelate, Radial blur...**), **Song / SFX**, **Time warp**, **Teleport**

## Gameplay objects
We have the full core set: all 8 modes, spikes, blocks, slabs, saws, all orbs and pads, gravity/size/mirror/dual/speed portals and coins. Missing:
* **slopes**
* **teleport portals**
* the green gravity toggle portal
* half-block and edge spikes
* collectibles beyond coins (keys and similar)
