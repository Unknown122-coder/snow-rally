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

**Same speed as before?** Not everywhere. Plugged in, production builds of M1 and M2 measured in turns. Milliseconds per picture (median, all runs in brackets), everything on, 1.3 million pixels. The places are similar, not identical, because the stages differ.

| | M1 | M2 | Difference |
|---|---|---|---|
| Just before the lake | 27.7 (27.1, 28.3, 29.1, 27.7, 27.4) | 26.2 (25.4, 26.5, 26.1, 26.2, 26.3) | -5% |
| On the lake | 25.7 (25.7, 20, 27) | 29.2 (29.2, 28.8, 29.6) | **+14%** |
| Forest | 27.7 (27.1, 27.7, 27.7) | 29.9 (29.2, 29.9, 32.1) | +8% |

The lake misses the 10% we allowed. Earlier, shorter runs varied a lot (M2 near the lake: 21 to 31 ms), so single runs prove nothing here. The dark forest has not been repeated this way yet.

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

## Repeat them

```
npm run dev -- --port 5179
node tools/profile.mjs http://localhost:5179/ forest 1-4        # or lake, dark, hairpin, or metres
node tools/tour.mjs http://localhost:5179/ <folder> 500,1185    # pictures at these metres
```
