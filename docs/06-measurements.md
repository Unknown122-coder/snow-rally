# 06 · Measurements

## M1, 2026-12-31: is it the same game?

A script (`tools/capture.mjs`, removed after M1) drives the kit's `finished-game.html` and our build with the same clock and takes the same 13 pictures at 1280×720, from everything off to everything on. The top 60 rows are left out, because the kit draws its display there.

- Position and speed of the car: identical in all 13.
- Average difference per pixel: 0.00 of 255 in all 13. In four pictures checked pixel by pixel, two were identical and two differed in 11 and 16 of 844,800 pixels.

## M1: how fast is it?

**These numbers were taken on battery (39 to 35%, Balanced power plan). A laptop slows its graphics chip on battery, so they are the low end. The plugged-in numbers are under M2 below.**

Intel Arc integrated graphics, 1520×855 (1.3 million pixels, the most the game draws by default), milliseconds per picture, `tools/profile.mjs`. 16.7 ms is 60 fps, 33 ms is 30 fps.

| | Forest | Lake | Dark forest |
|---|---|---|---|
| Everything on | 33 to 49 | 43 | 64 |
| of which our code on the processor | 14 to 16 | 13 | 14 |
| Everything off | 13 to 21 | 24 | 17 |
| The kit, everything on (lake only) | | 60 | |

The ranges are repeated runs: the machine changes speed by itself while it is measured, so only large differences mean something.

What each effect adds, in the forest. Anything under about 3 ms is noise:

| Effect | ms | Effect | ms |
|---|---|---|---|
| Soft shadows | 18.6 | Motion blur | 2.4 |
| Procedural noise (real trees and rocks) | 7.4 | Ambient occlusion | 1.9 |
| Wheel spray | 5.8 | Volumetric light | 1.8 |
| Lake mirror | 5.7 | Normal maps | 1.6 |
| HDRI sky | 4.4 | Film, glow, roughness | about 0 |

Loading takes about 18 s on battery from the development server, most of it shaping the ground and planting trees rather than downloading.

## What this tells us

- Shadows are the first place to save. The whole forest is drawn a second time for them.
- The mirror is drawn from 330 m before the lake, even while trees hide it.
- 14 ms of our own code per picture is too much for 60 fps by itself. The wheel spray, which works out every flake again for each picture, is the first suspect.
- Loading should be cut by baking the ground and trees in advance (already planned for M5).

## M2, 2026-12-31: the curved road

**Same speed as before?** Yes, within the 10% we allowed. Plugged in, production builds, everything on, 1.3 million pixels, milliseconds per picture (two full runs). Both builds were open at once and took turns every few pictures (`tools/compare.mjs`). The places are similar, not identical, because the stages differ.

| | M1 | M2 | Difference |
|---|---|---|---|
| Forest (1150 m / 1420 m) | 27.4, 27.7 | 21.9, 22.1 | -20%, -21% |
| Just before the lake (1208 m / 1640 m) | 21.6, 21.4 | 19.8, 19.8 | -9%, -8% |
| On the lake (1240 m / 1672 m) | 19.3, 19.2 | 19.6, 19.6 | +1%, +1% |
| Dark forest (1670 m / 2060 m) | 28.0, 27.9 | 25.0, 25.4 | -10%, -9% |

That is 39 to 51 fps with everything on. 60 fps (16.7 ms) is still to be earned, in M6 with the presets and M7.

**Do not compare separate runs.** Measured one build after the other, the laptop's changing speed gave anything from 3% to 14% slower on the lake for the same two builds, and single runs from 20 to 33 ms.

**Loading:** 3.1 s against 3.8 s for M1 (three runs each, same tool, this laptop, no download). The stage itself is worked out in about 0.8 s.

**Holes:** the browser test looks at the bare ground from five angles every 20 m and counts pixels where there is none. It first found cracks in 224 pictures; now 0 of about 710.

**Driving the test stage** (2,637 m to the finish), simulated:

| | Time | Resets | Off the road |
|---|---|---|---|
| Automatic driver | 70.4 s | 0 | 0 s |
| Gas held down, no steering | 67.3 s | 11 | 14.6 s |
| Brakes for corners, no steering | 71.9 s | 1 | 2.8 s |

Two things M3 has to fix:
- Crashing is faster than driving well, because a reset gives you 40 mph for free.
- The kit's steering help does nearly all the work. It needs the lighter setting from 02.

## M3, 2027-01-01: rally rules

**Speed.** Plugged in, production builds, side by side, everything on, 1.3 million pixels. Milliseconds per picture in two runs, and the median difference from M2.

| | M2 | M3 | M3 with the ghost on the road |
|---|---|---|---|
| Forest (1420 m) | 25.9, 23.8 | 24.0, 23.0 (-7%, -5%) | 24.7, 23.1 (-4%, -3%) |
| Just before the lake (1640 m) | 23.8, 23.3 | 21.3, 21.2 (-8%, -9%) | 22.7, 21.6 (-4%, -6%) |
| On the lake (1672 m) | 20.8, 22.5 | 19.1, 20.2 (-8%, -10%) | 20.5, 20.7 (-3%, -7%) |
| Dark forest (2060 m) | 29.1, 25.8 | 25.9, 23.9 (-10%, -7%) | 27.4, 24.6 (-6%, -5%) |

Three rivals less and one ghost more makes it a little faster. On battery the same laptop needs about twice as long (41 to 49 ms).

**Handling.** The first version was tuned with a simulated driver that was too skilled. The first real test drive found all three kinds of help the same, crashes in every corner and no ghost to be seen. All of that was true, so the car was reworked. `tools/clumsy-driver.mjs` now drives like a beginner: 0.25 s late, holding keys down, misjudging corner speeds. Averages of 8 runs at normal pace:

| | Crashes before | Crashes now | Time before | Time now |
|---|---|---|---|---|
| Full | 43.8 | 0 | 181 s | 75 s |
| Light | 64.6 | 0.8 | 225 s | 77 s |
| Off | 70.6 | 29.9 | 238 s | 162 s |

- Holding a key for one second at 55 mph, before: Light and Off both turned the car 40° with a 19° slide. Now: Full 0° (it stays on the road), Light 15°, Off 32°.
- The handbrake held for one second at 55 mph, before: 107° and a spin. Now: 37° on Light, 64° on Off, and it cannot spin.
- Something solid stood within 4.5 m of the middle along 837 m of the road. Now nothing within 7 m, and up to 12 m outside corners.
- Without steering, Light needs about 116 s, so it does not drive by itself.

Off is still hard for the clumsy driver. These are still simulations; a person has to confirm them. The speed table above was measured before this rework, which hardly changes what is drawn (fewer trees at the road).

**Second rework, after the second test drive: drifting.** Light barely turned and never slid, Off slid from small corrections. The tyre model was replaced by one made for drifting (`src/core/physics.js`). Same clumsy driver, normal pace, averages of 8 runs, first rework → now:

| | Light | Off |
|---|---|---|
| Widest slide in corners | 2–9° → 27–33° | 9–52° → 39–59° |
| Slide from small taps on a straight, 33 to 89 mph | 2.9–6.7° → 1.6–2.8° | 3.6–6.9° → 2.4–5.3° |
| Turned after holding a key 0.5 s at 55 mph | 7° → 17° | 14° → 32° |
| Crashes in a run | 0.8 → 0 | 29.9 → 1.0 |
| Time | 76.8 s → 75.0 s | 162 s → 81.5 s |

On a flat open surface a held turn settles at 29° (Light) or 38° (Off), and is under 2° half a second to 0.6 s after letting go. The numbers of the first rework above no longer describe the car. Simulated again; a person has to confirm it.

**Third rework, after a recording of the third test drive.** It showed the nose swinging back out after a drift, the same wide slide at 100 mph as at 40, corners taken far too fast, and a road too narrow for a drifting car. Now the path comes round to the nose (about 80% path, 20% nose), fast bends need little slide, Light brakes when needed, and the road is 8.4 m wide instead of 6 m. Clumsy driver, averages of 8 runs:

| | Full | Light | Off |
|---|---|---|---|
| Crashes, normal pace | 0 | 0 | 4.1 |
| Crashes, never braking | 0 | 0 | 15.1 |
| Time, normal pace | 75.1 s | 74.4 s | 87.1 s |
| Widest slide, fast bends to hairpin | | 10–25° | 18–44° |

The clumsy driver steers a little more by the nose than in the tables above, so its Off numbers are not comparable with them. Frame times were not measured again.

## Repeat them

```
npm run dev -- --port 5179
node tools/profile.mjs http://localhost:5179/ forest 1-4        # or lake, dark, hairpin, or metres
node tools/compare.mjs old=<url>@1150,1240 new=<url>@1420,1672  # two builds, side by side
node tools/tour.mjs http://localhost:5179/ <folder> 500,1185    # pictures at these metres
```
