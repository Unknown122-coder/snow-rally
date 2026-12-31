# 06 · Measurements

## M1, 2026-12-31: is it the same game?

`tools/capture.mjs` drives the kit's `finished-game.html` and our build with the same clock and takes the same 13 pictures at 1280×720, from everything off to everything on. The top 60 rows are left out, because the kit draws its display there.

- Position and speed of the car: identical in all 13.
- Average difference per pixel: 0.00 of 255 in all 13. In four pictures checked pixel by pixel, two were identical and two differed in 11 and 16 of 844,800 pixels.

## M1: how fast is it?

**These numbers were taken on battery (39 to 35%, Balanced power plan). A laptop slows its graphics chip on battery, so they are the low end. They need repeating plugged in before we judge the 60 fps target.**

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

## Repeat them

```
npm run dev -- --port 5179
node tools/profile.mjs http://localhost:5179/ forest 1-4
node tools/capture.mjs http://localhost:5179/ <folder>
```
