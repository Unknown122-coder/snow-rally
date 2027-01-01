# 02 · Game design

## The loop

```
Title → Stage select → 3, 2, 1, GO → Drive → Finish → Result
                           ↑                          │
                           └──── R: again (< 1 s) ────┘
```

A run is 1.5 to 2.5 minutes. Everything outside the run is kept short: two key presses from the title to the start line, one key from the result back to the start line.

## Stages

Version 1 ships **five stages**, each 2.5 to 4.5 km. Each is built by the stage generator from a seed plus a short description, then checked by hand. Each has one idea:

| # | Working name | Idea | Length |
|---|---|---|---|
| 1 | Open valley | Fast and wide. Teaches the notes with gentle corners | 2.5 km |
| 2 | Pine avenue | Narrow road between trees, light and shade, two jumps | 3 km |
| 3 | Lake crossing | Sweepers down to the ice, across it, and a climb out | 3.5 km |
| 4 | The hill | Hairpins up and down. The handbrake stage | 3 km |
| 5 | Long night | The longest one, in the dark, on headlights and notes | 4.5 km |

What a road can contain: straights, corners of every tightness, hairpins, crests and jumps, narrow parts, ice patches, a lake crossing, high snow banks, forest close to the road, open views.

## Rules

- **Start.** The car is held on the line during the countdown. The clock starts on GO.
- **Clock.** The game runs in fixed steps of 1/120 second, so times are exact and shown to 0.01 s.
- **Checkpoints.** Three or four per stage. Each shows the gap to your best run: green if ahead, red if behind.
- **Finish.** Cross the line, the car slows by itself, the result appears.
- **Leaving the road.** Snow banks and deep snow slow you down hard. Trees and rocks near the road are solid: hit one and you stop dead. There is no damage.
- **Start again.** Enter goes back to the start line at any time.
- **Reset.** R puts you back on the road, standing still. No extra penalty: the standing start already costs three to four seconds. The game resets you by itself if you hold the gas for three seconds without getting anywhere, or are more than 25 m from the road.
- **Cutting corners.** Not policed by rules. The deep snow and the trees do it.

## Pace notes

This is the feature that makes it rally, so it is specified most closely.

**The scale.** Corners are numbered 1 to 6. **1 is the slowest, 6 is the fastest.** A corner faster than 6 is not called at all. A corner that turns back on itself is a "hairpin".

The number is not set by eye. It comes from the speed the car can carry through the corner, worked out from the grip in the physics. Starting bands, to be tuned in milestone 4:

| Call | Speed the corner allows | Roughly this radius |
|---|---|---|
| hairpin | under 35 mph, turns more than 150° | under 15 m |
| 1 | under 40 mph | under 15 m |
| 2 | 40 to 50 mph | 15 to 25 m |
| 3 | 50 to 65 mph | 25 to 40 m |
| 4 | 65 to 85 mph | 40 to 70 m |
| 5 | 85 to 110 mph | 70 to 120 m |
| 6 | 110 mph and up | 120 to 220 m |

**The words.**

- Direction: `left`, `right`
- Shape: `long` (it goes on), `tightens`, `opens`
- Joins: `into` (next corner follows at once), `and` (short gap), or a distance: `50`, `100`, `150`, `200`
- Road: `over crest`, `jump`, `narrows`, `ice`, `onto lake`
- Warning: `caution` (a hard corner hidden behind a crest or after a long fast part)
- `finish`

Example: *"100. 5 right over crest, into 3 left tightens. Caution. Hairpin right."*

**How they reach the player.**

- Called by time, not distance: a note is given when you are about 3 seconds away at your current speed, so fast drivers hear it earlier on the road.
- Spoken with the browser's built-in voice.
- Shown as a strip of icons at the top of the screen: the current note large, the next two small. The game is fully playable with the voice off.
- Settings: voice on or off, calls earlier or later, icons on or off.

## Ghosts and medals

- **Pace car.** Until you have a time of your own, you race a steady run by the automatic driver. The screen says how far ahead or behind the ghost is, because a ghost behind you is out of sight.
- **Your ghost.** Your best run on each stage and condition is saved in the browser and drives with you as a see-through car. It cannot be hit.
- **Reference ghosts.** Each stage ships with three runs by the automatic driver at three skill levels. Their times are the bronze, silver and gold medal times.
- One ghost on the road at a time. You choose: your best, or the next medal you have not beaten.
- Because the automatic driver sets the medals, medal times stay fair when the physics is tuned: we re-run the driver and the times follow.

## Conditions

| Condition | Look | Effect on driving |
|---|---|---|
| Sunset | The kit's look: low orange sun, long shadows | None. The default |
| Night | Dark, headlight beams, light in the mist | You see less far. Notes matter more |
| Snowfall | Grey sky, falling snow, short view | Slightly less grip, short sight |

Each stage has a best time per condition. Stage 5 opens at night by default.

## Driving

- The car drifts, like in Forza Horizon or Need for Speed rather than in a simulator. Steering bends the path of the car. A turn that is held swings the tail out, nose into the corner, front wheels countersteering by themselves: wide in slow corners, little in fast ones. Let go and the tyres bite: the path comes round to where the nose points, in 0.7 to 0.9 s, and the nose hardly moves back. Steering against a slide catches it. Small taps hardly slide. The kit's tyre model was replaced for this; its suspension and flight over crests stay.
- The road is 8.4 m wide. It was 6 m until the third test drive; a drifting car needs more than half of that.
- Three surfaces: packed snow on the road (2 g of grip), ice on the lake and on icy stretches (62% of that, for the brakes and the engine too), deep snow off the road (1.25 g, and it slows you down hard).
- **Assist.** The kit quietly mixes an automatic driver into your steering. We keep that as a setting, and H changes it while driving. Full: it steers and brakes for corners, your keys move the car across the road. Light: you steer, a key always turns the car, it trims your steering a little to the corner, lines the car up with the road when you let go, and lifts the gas and brakes when you are too fast to make the next corner. Drifts up to about 25°. Off: nothing in between, drifts up to about 40°. Default Light.
- Handbrake on Space, for hairpins: a quicker, wider drift and a tighter turn.
- Gears change by themselves.
- Keys are on or off, so the wheel turns towards the key gradually. Snow banks are soft and lean the car back towards the road. Nothing solid stands within 8.5 m of the middle of the road, more outside corners.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Steer | ← → or A D | Left stick |
| Gas / brake | ↑ ↓ or W S | Right / left trigger |
| Handbrake | Space | A |
| Reset | R | Y |
| Camera | C | Right bumper |
| Pause | Esc | Start |

Two cameras: chase (as in the kit) and bonnet. There is no cockpit view because the car model has no interior.

## On the screen while driving

- Top centre: pace note strip
- Top left: stage clock, and the gap to your best at the last checkpoint
- Bottom right: speed and gear
- Left edge: a thin bar showing how far through the stage you are, with your ghost marked on it

## Sound

Engine (from the kit), tyres on snow and ice, a thud on landing and on impact, a beep at checkpoints, the co-driver. No music.

## Screens

- **Title.** The car on the start line, live. "Drive" and "Settings".
- **Stage select.** For each stage: an outline map, length, your best time, your medal, condition picker.
- **Settings.** Graphics (Low / Medium / High / Ultra / Auto), sound, co-driver, assist.
- **Result.** Time, medal, each split against your best, "Again" and "Next stage".
- **Pause.** Resume, restart, quit.
