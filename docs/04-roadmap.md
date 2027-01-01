# 04 · Roadmap

One milestone per go-ahead. After each: a report, then stop.

The order is risk first. The curved road is the part most likely to hurt, so it comes straight after the baseline, while changing course is still cheap.

| | Milestone | Size | What you can do at the end |
|---|---|---|---|
| M0 ✔ | Blueprint | S | Read these documents |
| M1 ✔ | Baseline | M | Run the kit's game from our own code |
| M2 ✔ | Curved road | **L** | Drive a stage with a hairpin |
| M3 ✔ | Rally rules | M | Race the clock and your own ghost |
| M4 | Co-driver | M | Hear and see the pace notes |
| M5 | Stages and conditions | L | Pick from five stages, three conditions, chase medals |
| M6 | Shell and feel | M | Use it like a finished game, with a gamepad |
| M7 | Release | S | Send someone the link |

## M1 · Baseline (done 2026-12-31, results in 06)

- Project set up: Vite, three.js at the kit's version, Vitest, Playwright, git.
- Assets unpacked from the kit by `tools/extract-assets.mjs`.
- The kit's source ported into the layout in 03, rewritten to be readable. The film mode and its recorded race are left out.
- The twelve switches still work on debug keys. The presets come in M6.
- Frame times measured on this laptop for each effect.

**Done when:** `npm run dev` shows the same game as `finished-game.html`, side-by-side pictures match, the console is clean, and the frame-time numbers are written down.

## M2 · Curved road (done 2026-12-31, results in 06)

- `core/track.js`: road line from pieces, the (x, z) to (s, d) lookup, the track map.
- Ground height and ground mesh rebuilt on it. Shaders moved off the z coordinate.
- Physics, camera, trees, rocks, shadows and the lake moved over.
- One test stage written by hand: sweepers, two square corners, a hairpin, a crest, a lake.

**Done when:** you can drive that stage at full quality with no holes or seams in the ground, the automatic driver completes it, the road tests pass, and frame times are within 10% of M1.

**Decision point:** passed. The curved road is solid, the fallback is not needed.

## M3 · Rally rules (done 2027-01-01, results in 06)

- Countdown, clock, checkpoints with splits, finish line, result screen.
- Reset to a standstill. Today it hands you 40 mph, which makes crashing faster than braking (see 06). Solid trees and rocks.
- Best times saved in the browser. Your ghost recorded and played back.
- The three rival cars removed.
- First handling pass now that there are corners: grip, assist levels, handbrake.

**Done when:** you can drive the test stage, finish, see a time, press R and beat it with your ghost alongside.

## M4 · Co-driver

- `core/notes.js`: split the road into corners, grade them, add shape words, joins, crest and caution calls.
- Icon strip. Voice. Settings for both.
- Tests for grading and a stored note sheet for the test stage.

**Done when:** you can drive the test stage for the first time on notes alone and not be surprised by a corner.

## M5 · Stages and conditions

- `core/stagegen.js`: a stage from a seed and a description, keeping the two limits.
- The five stages, each tuned by hand after generating.
- `tools/bake-stage.mjs`: road table, track map, notes, three reference ghosts, medal times.
- Night and snowfall.

**Done when:** all five stages are drivable in every condition they allow, each has three medal times, and the automatic driver's times are stable from one bake to the next.

## M6 · Shell and feel

- Title, stage select with outline maps, settings, pause.
- Graphics presets and Auto.
- Gamepad. Bonnet camera.
- Sounds: impacts, checkpoint, tyres.
- Loading screen with progress.

**Done when:** someone who has never seen it can go from the link to finishing stage 1 without being told anything.

## M7 · Release

- Speed pass on this laptop against the targets in 03.
- Checked in Chrome, Edge and Firefox.
- Deployed to GitHub Pages at unknown122-coder.github.io/snow-rally by a GitHub Action. README with pictures and a short clip. Portfolio entry.

**Done when:** the link works on a machine that is not this one.

## After version 1, unplanned

Daily stage from the date with an online leaderboard. Replays and a photo mode. More cars. Damage. Touch controls.
