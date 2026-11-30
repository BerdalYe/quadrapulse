# Geometry Dash 2.2 – research summary (for QuadraPulse)

Units: 1 block = 30 units. Physics runs at 240 steps per second. Vertical velocity
is kept in GD's own velocity units, and position changes by `vy * 0.225` units per
step. That works out to 54 units/s for each unit of velocity.

## 1. Speeds
| Portal | Multiplier vs 1x | Units/s | Blocks/s |
|---|---|---|---|
| 0.5x (slow) | 0.807 | 251.16 | **8.37** |
| 1x (normal) | 1.000 | 311.58 | **10.39** |
| 2x (fast) | 1.243 | 387.42 | **12.91** |
| 3x (very fast) | 1.502 | 468.00 | **15.60** |
| 4x (fastest) | 1.849 | 576.00 | **19.20** |

The sources agree, and these match your reference values (8.4 / 10.4 / 13 / 15.6 / 19.2).
The names "0.5x…4x" are labels only. The real multipliers are about 0.81 / 1 / 1.24 / 1.5 / 1.85.

## 2. Cube
* Jump velocity at 1x is 11.180032. Gravity is 0.958199 per step × 0.225 (`vy -= g·0.225` each step). Each speed has slightly different values (0.5x: 10.62/0.9402, 2x: 11.42/0.9572, 3x/4x: 11.23/0.9612).
* Converted to world units: v0 ≈ 604 u/s and g ≈ 2794 u/s² (≈ 93 blocks/s²).
* **Jump height ≈ 65 units ≈ 2.17 blocks.** The wiki says ≈ 2.13. One clone says 2.6, but that is an outlier. **Air time ≈ 0.43 s.** That covers about **4.5 blocks at 1x**, so a triple spike can be cleared at 1x.
* Terminal fall velocity is 15 (≈ 810 u/s).
* **Holding:** while the button is held, the cube jumps again on the first step it is on the ground. There is no press buffer: a press made in the air and released before landing does nothing.
* Rotation: the cube turns at 180° per 26/60 s while airborne (one normal jump ≈ 180°, i.e. two quarter turns). On landing it snaps to the nearest 90°.
* Mini: jump × 0.8, which gives **≈ 1.39 blocks**. The wiki says 1.36.

## 3. Game modes
| Mode | Movement (per 240 Hz step) |
|---|---|
| Ship | Holding: `vy += g·0.225·0.4` up (×0.5 instead of ×0.4 if still falling). Released: `vy -= g·0.225·0.4·(0.8 falling / 1.2 rising)`. Max speed 8 up and 6.4 down (÷0.85 for mini). Can slide on floors and ceilings. |
| Ball | Gravity × 0.6. A press while grounded flips gravity and gives about 0.3·v0 toward the new floor. Holding repeats the flip on every landing. |
| UFO | A press sets vy = 7 (mini 6.8), but only if that is higher than the current vy. Gravity ×0.5·(1.2 rising / 0.8 falling). Same speed limits as the ship. |
| Wave | Moves at 45° (mini: 2:1 slope, ≈63°). Holding goes up, releasing goes down. Hitbox is only 10×10. Slides along flat surfaces. |
| Robot | Jump is 0.5·v0. While held, gravity is cancelled for up to ~0.28 s (charge reaches 1.5 at 0.0225 per step). Gravity × 0.9. Full jump ≈ 3.4 blocks, a tap ≈ 1 block. |
| Spider | Gravity × 0.6. A press while grounded flips gravity and **teleports** the spider to the first surface in that direction. |
| Swing | Gravity × 0.4 (mini 0.6). Each press flips gravity and keeps 80% of the velocity. Max speed ±8. |

Floor/ceiling bounds when entering a portal: ship, UFO, wave and swing get a 10-block corridor (300 units). Ball and spider get 8 blocks (240). Dual gets 9 blocks (270, or 300 when flying). The floor is `max(0, 30·floor((portalY − B/2)/30))`. Velocity is halved when switching into or out of a flying mode, and when gravity flips through a portal.

## 4. Orbs, pads, portals
*Orbs* (activated by a press while overlapping, or by holding into one if that press hasn't been used yet. Each orb works once per pass. v0 = cube jump velocity at the current speed):
* Yellow: jump of 1.0·v0 (robot 0.9, ship/UFO ≈ 0.7).
* Pink: 0.72·v0 (ship 0.37, UFO 0.42, ball 0.77).
* Red: 1.38·v0 (ship 1.0, UFO 1.02, ball 1.34, robot 1.28).
* Blue: flips gravity, with a small push of 0.4·v0 toward the new floor.
* Green: flips gravity and then jumps (a yellow-orb jump in the new direction).
* Black: slams toward the floor (vy = −15; −14 for flying modes).
* Dash (green): moves in a straight line at the orb's angle (max 70°) with no gravity, as long as the button is held. Dash (pink/magenta): flips gravity, then dashes.
* Ball and spider get ×0.7 of the orb velocity. Swing gets ×0.6. The wave is affected only by gravity orbs and dash orbs.

*Pads* (activate on touch): yellow vy = 16 (≈ 4.4 blocks high), pink 0.65·16, red 1.25·16, blue flips gravity (0.4·16 toward the new floor). Ball, spider and swing get ×0.6.

*Portals*: mode (cube/ship/ball/UFO/wave/robot/spider/swing); gravity (blue = normal, yellow = upside down); size (pink = mini at 0.6 scale, green = normal); mirror (flips the screen horizontally); dual (adds a second player with opposite gravity; both use the same input); speed (5 tiers above).

## 5. Hitboxes
* Player outer box is 30×30 for every mode (wave 10×10, spider 27, mini ×0.6). The **inner box is 0.3×** the outer one (9×9). Only the inner box can be killed by solid blocks.
* Landing on blocks uses the outer box. If the player's bottom was within 10 units (6 for flying modes) of the block top on the previous step, the player snaps on top. **Touching a block's side lets the outer box overlap until the inner box touches, then you die.** A cube or robot hitting the underside of a block dies. Ship, UFO, wave and swing can slide along it.
* Hazards are checked against the outer box. A **full spike's hitbox is only 6×12 units, centred** in its 30×30 tile, so the tip and base corners are safe. A small spike is 6×5.6. Saws use circles: large r ≈ 32.3, medium 21.6, small 12 (a bit smaller than the drawn blade).

## 6. Camera, HUD, practice, completion
* The camera keeps the player at a fixed horizontal offset (left third of the screen). Vertically it only moves when a cube or robot nears the top or bottom of the view. In flying modes it locks to the portal's corridor, and the floor and ceiling bars slide in.
* Progress % is player x divided by level length, shown in a top bar. "Attempt N" is written in the world at the start of each attempt. The restart after death is about 1 s in GD (this build uses 0.4 s as you asked).
* Practice mode: the player places checkpoints anywhere (PC: **Z** places, **X** removes the last one). Dying respawns at the last checkpoint with its full state (mode, speed, gravity, velocity). Practice has its own % record (shown as a second bar in level select).
* Completion: the player reaches the end wall, a "Level Complete" effect plays, then a panel shows **attempts, jumps and time**, with buttons for replay and menu.

## 7. How official levels are built
* Levels last about 1–2 minutes. Each starts with an easy intro so the music and rhythm settle. Most jumps fall on beats (often every beat or every two beats). Difficulty ramps inside each section.
* **Game-mode portals and colour changes line up with musical drops.** Calm parts are cube, and drops are ship, ball, wave and similar. Speed changes and gravity flips mark new phrases. Short breathers come between sections, and the level ends with a calm outro before the end wall.
* Phrases are 4 or 8 bars long, and patterns repeat with variation so they can be learned.

## Disagreements and choices
* Cube jump height: 2.13 (wiki snippet) vs 2.17 (from constants) vs 2.6 (one clone). **Used the constants (≈ 2.17)**, which match the wiki to within 2%.
* Orb descriptions: one third-party guide claims red and blue are horizontal dashes. The other sources (and the game's editor) say red is a big jump and blue flips gravity. **Used the majority.**
* Some values in the recreation are tagged "estimated" (robot boost, spider teleport, the yellow-orb factor in flying modes, non-cube pad factors). I used them and list them as approximations.
* Robot tap height and ship "falling-boost" behaviour vary between sources. I used the recreation's formulas.

## Sources
* [Geometry Dash Wiki – Portals](https://geometry-dash.fandom.com/wiki/Portals) (speed values, cube/mini jump heights; read via search snippets. The page could not be fetched directly from this sandbox.)
* [GD-Remake – GD 2.2 physics recreated in Python (constants.py, player.py, objects.py)](https://github.com/alpbayrak031-hash/GD-Remake): main source of per-step constants, hitboxes, orb and pad factors
* [camila314/gdp – decompiled GD physics reference](https://github.com/camden314/gdp) (gravity multipliers per vehicle: ball/spider/swing 0.6, robot 0.9)
* [Geometry Dash beginner building tips (gamenguides)](https://www.gamenguides.com/geometry-dash-beginners-building-tips-and-tricks): speeds in blocks per second
* [RobTop official editor guide (PDF)](https://www.robtopgames.com/files/GDEditor.pdf) (found by search; the host is blocked from this sandbox, so not read in full)
* [ludo.guide – understanding hitboxes](https://www.ludo.guide/guide/geometry-dash/the-ultimate-rhythm-platformer-guide/advanced-gameplay-strategies-tips/understanding-hitboxes-collision-detection), [ludo.guide – pads & orbs](https://www.ludo.guide/guide/geometry-dash/the-editor-level-creation/pads-orbs-jump-yellow-pink-red-green-blue-dash)
* [itch.io discussion – spike hitbox smaller than sprite](https://itch.io/post/10766326)
* [Switchblade Gaming – beginner's guide to the modes](https://www.switchbladegaming.com/indie-games/geometry-dash/beginners-guide-nine-modes/), [Everything Geometry Dash – gamemodes](https://sites.google.com/students.uppercapetech.org/everythinggeometrydash/gamemodes)
* [pythagon-code/Dash (orb mechanics list)](https://github.com/pythagon-code/Dash)
