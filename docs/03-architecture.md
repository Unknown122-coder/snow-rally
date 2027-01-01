# 03 · Architecture

## What we start from

Facts from reading the kit (`D:\rally-skill\rally`). Written before running it; what we measured since is in 06.

- The finished game's source is 8 files, about 101 KB of JavaScript, written very densely (one statement after another on long lines). It is a reference to port from, not a codebase to extend as it is.
- It uses three.js 0.185 and no other library.
- Its pictures and models are packed inside `finished-game.html` as 14 embedded files, about 11 MB without the film recording: nine textures, a mountain height picture, the sunset sky (2 MB), the car model (3.2 MB), two fonts. They can be unpacked with a short script.
- This PC: Intel Core Ultra 7 155H, Intel Arc integrated graphics, 1920×1200 screen, Node 24, Python 3.12, git.

## Tools

| Job | Choice | Why |
|---|---|---|
| Language | Plain JavaScript modules | The kit is JavaScript. No translation step between us and the reference |
| Build and dev server | Vite | Instant reload, one command to build a static site |
| 3D | three.js, pinned to the kit's version | The kit's shaders hook into three.js internals. A newer version may break them |
| Unit tests | Vitest | Runs the game's core in Node, no browser needed |
| Browser tests | Playwright | Opens the game, checks the console, drives, takes pictures |
| Hosting | GitHub Pages, built by a GitHub Action | Lives next to the code. No server to run. Static files are all we need |

## Layout

```
src/
  core/      no three.js, no browser. Runs in Node as well.
    noise.js      value noise and fbm, seeded
    track.js      the road line, and finding where a point is on it
    land.js       the height of the land, on a grid
    stage.js      one stage: road, land, zones, lake, and everything on it
    scenery.js    where trees and rocks stand, and which are solid
    physics.js    the car (from the kit's drive.js)
    pilot.js      the automatic driver
    notes.js      pace notes from the road shape
    run.js        one run: countdown, clock, checkpoints, finish, reset, steering help
    ghost.js      record, pack and play back a run
    stagegen.js   build a stage from a seed and a description
  render/    three.js only
    terrain.js  snow.js  forest.js  rocks.js  mountains.js  sky.js
    car.js  spray.js  fx.js  quality.js
  game/      ties it together in the browser
    loop.js  input.js  camera.js  audio.js  codriver.js  storage.js
  ui/        screens and the in-game display
tools/
  extract-assets.mjs   one-time: unpack the kit's pictures and models
  bake-stage.mjs       build a stage's data and its reference ghosts
stages/      one description file per stage
public/      unpacked assets and baked stage data
tests/
```

The rule that matters: **`core` never imports three.js or touches the page.** That is what lets the same code run the game in the browser, the tests in Node, and the tool that produces medal times.

## The track engine

This is the hard part, so it gets the most space.

### The problem

In the kit, "how far along the road you are" is simply the world z coordinate, and the road is a sideways wiggle on top of that. Everything leans on this: the ground mesh, six places in the shaders, the physics, the camera, which trees are drawn. It is why the road cannot turn more than about 20 degrees: a road defined as "x for each z" can never turn back, and it gets narrower the more it turns.

### The replacement

1. **The road line.** A stage is a list of pieces: straight, corner (radius, angle), with eased joins between them so the steering is smooth. From that we compute one point per metre: position, direction, curvature, height, width. This table is the road.
2. **Where am I?** Everything needs to turn a world position (x, z) into road coordinates: `s` (metres along) and `d` (metres right of the middle).
   - Cars remember their last `s` and search a few metres either side. Cheap and exact.
   - For everything else there is a **track map**: a grid over the whole stage, one cell every 2 m, holding the nearest `s` and `d`. It is computed once per stage (a few MB) and also handed to the shaders as a texture.
3. **Ground height** is defined for any (x, z), in two layers that blend:
   - within 14 m of the road: the kit's road profile (crown, ruts, banks) using `s` and `d`
   - further out: a grid with a point every 2 m (`core/land.js`): like the road close to it, rolling country further out
4. **Ground mesh.** A finely divided ribbon that follows the road out to 14 m each side, and square tiles of coarser ground beyond it, drawn in less detail further away.
5. **Two limits the stage generator must keep** (`checkTrack`):
   - no corner tighter than 12 m radius
   - no two parts of the road closer than 40 m, unless they are less than 160 m apart along the road

   Inside a hairpin 14 m of ribbon would still fold over itself. So the ribbon narrows by itself wherever another part of the road comes close, and its edge always has exactly the height of the land grid.
6. **Shaders** get `s` and `d` per point on the ribbon instead of reading z, and look them up in the track map elsewhere.
7. **Trees, rocks and culling** are grouped by square tile instead of by distance along the road. Far trees are pictures that turn towards the camera, because the camera now looks in every direction.
8. **Lake.** At most one per stage, placed on a nearly straight part. The mirror stays as it is: it only needs the height of the ice.
9. **Sun.** A fixed compass direction per stage. Unlike the kit, the sun will sometimes be behind you. The generator turns the stage so its longest fast section faces the sun.

### If it goes wrong

The fallback is a z-forward road with much stronger bends (up to about 50 degrees) and a width correction. That gives real corners but no hairpins. Stage 4 would be dropped. We decide at the end of milestone 2, not before.

## Repeatable physics

- Physics runs in fixed steps of 1/120 s, apart from drawing. The kit already does this.
- Nothing in `core` uses `Math.random`. Random numbers come from a seed.
- So the same inputs give the same run on the same machine, which is what tests and the bake tool rely on.
- Honest limit: different browsers may round `sin` and friends differently, so a run is not guaranteed to replay identically on another machine. That is why ghosts store positions and do not re-run the physics.

## Ghost format

- 30 samples a second of position, heading, pitch, roll, steering and place on the road, as plain 32-bit numbers. About 160 KB for a two-minute run. Reference ghosts ship as files, so M5 should pack them smaller.
- A ghost carries a code made from the stage description. When a stage changes, its old ghost no longer counts.
- Alongside it, the input log (one byte per step, about 15 KB). Not used in version 1. It is there so an online leaderboard could check a time later by re-running it.
- Player ghosts live in the browser's IndexedDB. Reference ghosts ship as files.

## Stage data

A stage description is a small JSON file: seed, pieces or generator settings, features (lake, jumps, forest density), allowed conditions. `bake-stage` turns it into the road table, the track map, the pace notes, three reference ghosts and the medal times. Baking uses the same `core` code as the game, so the two cannot disagree.

## Graphics quality

The kit's twelve effects become one setting.

| Preset | Roughly |
|---|---|
| Low | Noise, normal and roughness maps, sunset sky. Smaller picture |
| Medium | Adds shadows, shade in gaps, wheel spray |
| High | Adds the lake mirror, glow in the snow, light beams |
| Ultra | Adds motion blur and the full film grade at full size |
| Auto | Measures the first seconds and picks one |

The kit already shrinks its picture on slow machines. We keep that.

**Target:** 60 frames a second on this laptop on Medium, 30 or better on High. This is a target, not a measurement. Milestone 1 measures the kit as it is, with the kit's own timing hooks, before we promise anything.

## Tests

- **Road:** a point placed at (s, d) is found again at the same (s, d). Generated stages keep both limits.
- **Notes:** known corners get the expected call. A full stage's notes are stored and compared, so a change shows up.
- **Physics:** same inputs, same result. The automatic driver finishes every stage inside a time window.
- **Browser:** the game loads with no console errors, drives ten seconds, and a picture is taken.
- **Speed:** a script records frame times per preset, so a slowdown is noticed.

## Credits and licence

- Built on the rally kit, whose page states its code, car, snow and sound were made by Claude Opus 5.6 and may be used and changed.
- three.js: MIT. Inter: OFL. Sky: Poly Haven, CC0.
- Our code: MIT.
