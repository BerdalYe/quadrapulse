# Design research: pacing, decoration, replay value

These notes cover level craft and retention. Physics are covered in `RESEARCH.md`.

## 1. Pacing
* **Sawtooth, not a ramp.** Alternate hard and easy stretches instead of a steady climb. Rest areas stop fatigue and make the next peak feel bigger by contrast. A good level curve starts low, rises, dips briefly, climbs to a peak near the end, then resolves.
* **Rhythm is the core verb.** In 2D platformers, difficulty comes mostly from the timing and repetition of distinct actions. New content and hard parts raise intensity. Repetition and easy parts lower it.
* **Applied here:** each level is a chain of 4–8 bar phrases:
  * The intro is a cube section with very few obstacles while the song settles.
  * Each music drop brings a new mode, a colour change and a pulse.
  * The section after a drop is a short breather (2 bars, low density).
  * The hardest phrase comes about 75% of the way through.
  * The last 2 bars are calm before the end wall.
  * Within a section, the obstacle pattern changes every phrase (no identical pillar gates back to back).

## 2. Decoration
* **Layers.** Background art sits furthest back and the middle ground in front of it, both behind the player. Layered ground elements and decorative blocks add depth.
* **What decoration covers.** Featured-quality levels decorate in five areas: block design, ground decoration, air decoration, a custom background, and pulses or movement. Pulsing colours brighter on the beat makes a level feel alive.
* **Readability first.** Effects that hide what the player must read are the most common failure. Screen shake everywhere becomes noise. A full screen of wobbling particles makes it hard to learn what matters. Feedback should be strongest for the most frequent actions, and short.
* **Applied here:**
  * Each level gets its own **theme**: background art in 3 parallax layers, a ground style, a block style, and middle-ground decoration. A theme changes the shapes, not just the colour.
  * Hazards stay the highest-contrast objects: dark fill, bright outline, beat glow. Decoration is drawn behind gameplay objects at lower opacity, and never uses the spike shape or colour.
  * The beat drives the glow on block and spike outlines, the ground line, background accents and small ground particles. Mode-switch drops get one short camera "punch" (≤3% zoom, under 0.3 s) and nothing else shakes.
  * The opening seconds always show decoration (intro structures, floating shapes, the level name), so no level starts on an empty floor.

## 3. Replay value (for the progression milestone)
* Creators may place **up to three coins** per level, and **every coin must be collectible** before a level counts as verified. Coins are only kept if you finish the run. Coins usually sit on a riskier or hidden route.
* Achievements reward cumulative totals (attempts, jumps, coins, completions), so every session moves some number forward.
* **Applied here (next milestone):** 3 coins per level on risk routes, with the bot extended to prove each coin can be collected in a winning run. Stars and coins unlock icons, colours and trails. Also achievements and a stats screen.

## Sources
* [RobTop official editor guide (layers BG/MG)](https://www.robtopgames.com/files/GDEditor.pdf) (via search summary)
* [How to make a featured level (deco components, pulses)](https://deploy-preview-14--gd-website.netlify.app/posts/featured-level-guide)
* [ludo.guide – decoration & scenery](https://www.ludo.guide/guide/geometry-dash/the-editor-level-creation/decoration-scenery-objects), [backgrounds & grounds](https://www.ludo.guide/guide/geometry-dash/the-editor-level-creation/backgrounds-grounds)
* [Practical Game Design – pacing (sawtooth curve, rest areas)](https://www.oreilly.com/library/view/practical-game-design/9781787121799/079f3295-2bc1-4f9d-908e-c537af8ddb02.xhtml)
* [Smith et al. – rhythm-based 2D platformer level design](https://expressiveintelligence.github.io/papers/smith-fdg-09.pdf)
* [Pacing Problems in Game Design](https://www.gamedeveloper.com/design/pacing-problems-in-game-design)
* [Juice that matters (readability first)](https://molbv.github.io/blog/2025-06-24-juice-polish.html), [Juice overload](https://www.wayline.io/blog/juice-overload-sensory-feedback-hurts-gameplay), [Camera punch pattern](https://gamejuice.pages.dev/patterns/camera-punch)
* [Secret coins vs user coins](https://mytour.vn/en/blog/kinh-nghiem-hay/geometry-dash-how-to-collect-secret-coins-from-easiest-to-hardest-mytour.html), [GD achievements list](https://www.exophase.com/game/geometry-dash-steam/achievements/)

## 4. Progression and unlocks (research for phase 2, step 3)
* **What drives replay in GD.** Stars come from completing levels and secret coins come from hidden routes. Together with a premium currency they unlock icons, vehicle icons, trails and achievements, and coins also gate the hardest main levels. Achievements are milestones (star totals, coin totals, jump counts, completing a level in normal or practice mode), and each one awards a cosmetic.
* **Applied here (our own system, not GD's list):**
  * Each level awards ★ stars on its first normal-mode completion and holds 3 coins on riskier routes.
  * The bot proves every coin can be collected in a winning run.
  * Coins only count once the run is finished.
  * Totals of ★ and coins unlock icon shapes, colours, trail styles and death effects.
  * Achievements cover milestones (attempts, jumps, completions, coins, practice clears, editor use). Each shows a toast and grants a cosmetic.
  * A stats screen shows the totals.

## 5. Music arrangement (research for phase 2, step 5)
* **Song form:** intro → build → drop → breakdown → build → drop → outro, in 8/16/32-bar blocks.
* **Builds** layer three things:
  * a snare roll that doubles in speed, with hits getting shorter and louder;
  * a rising noise sweep or riser;
  * a filter slowly opening over the last 4–8 bars.
* **The drop:** a short silence just before it makes it hit harder. In the drop, heavy sidechain ducking makes room for kick and snare. Clarity matters more than loudness.
* **Applied here:**
  * The synth now arranges every section by role:
    * intro: pads and an arpeggio filtered low;
    * groove: drums, bass and a plucked hook;
    * build: snare roll, white-noise riser, low-pass sweep and a half-beat gap before the drop;
    * drop: supersaw lead and chord stabs with sidechain pumping, a reese-like bass and full drums with fills;
    * breakdown: pads, piano-like plucks and reverb;
    * outro: thins out.
  * Web Audio has no sidechain input, so pumping is done by automating the music-bus gain on every kick. Reverb is a convolver with a generated impulse response.
  * BPM and section boundaries are unchanged, so every level stays in sync.

### Sources (sections 4–5)
* [Geometry Dash wiki – secret coins / creator points](https://geometry-dash.fandom.com/wiki/File:CreatorPoints.png), [Steam achievement list examples](https://steamcommunity.com/id/advis0r/stats/322170/achievements), [Exophase achievement list](https://www.exophase.com/game/geometry-dash-android/achievements/), [BlueStacks: unlocks overview](https://www.bluestacks.com/blog/game-guides/geometry-dash-lite/gd-all-secret-codes-en.html)
* [EDMProd – The Ultimate Guide to Build-ups](https://www.edmprod.com/ultimate-guide-build-ups/), [Cymatics – EDM song structure](https://cymatics.fm/blogs/production/edm-song-structure), [UJAM – hard-hitting drops](https://www.ujam.com/tutorials/how-to-construct-hard-hitting-edm-drops/), [MusicRadar – build up, break down](https://www.musicradar.com/how-to/build-up-break-down), [Splice – 6 tips for build-ups](https://splice.com/blog/?p=3524)
* [W3C Web Audio API (convolution reverb, dynamics compression)](https://www.w3.org/TR/webaudio/)
