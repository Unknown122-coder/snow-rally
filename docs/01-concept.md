# 01 · Concept

Working title: **Snow Rally**. Status: approved 2026-12-31 with all defaults, except hosting (GitHub Pages).

## The game in one paragraph

A stage rally game for the browser. One car, one snow stage, one clock. A co-driver reads the corners to you before you can see them. You finish, you see where you lost time against your own ghost, and you press one key to go again. It runs from a web link with no install, and it looks like the finished game in the kit.

## Why this and not the kit's game

The kit's finished game is a graphics demo with a car in it. It has one 2.3 km road that barely turns (I worked it out from the road formula: it never points more than about 20 degrees away from straight), three rival cars on rails, and no reason to drive it twice. Its twelve prompts only add graphics.

Real rallying is the opposite of that: a twisting road you have never seen, driven alone against the clock, with a co-driver calling the corners. None of that is in the kit, and all of it is buildable. So the kit gives us the look, and we build the game.

## Four pillars

Every feature has to serve one of these. If it serves none, it waits.

1. **Corners that matter.** The road has real bends, from flat-out sweepers to hairpins you need the handbrake for. This is the largest piece of engineering in the project (see 03).
2. **A co-driver.** Pace notes ("4 left, tightens, into 2 right over crest") are worked out by the game from the shape of the road, then spoken and shown. No stage needs hand-written notes.
3. **One more run.** Restart takes under a second. Your best run drives beside you as a ghost. Splits show green or red at each checkpoint. Medal times give you a target on day one.
4. **Looks real on a laptop.** We keep the kit's snow, forest, light and film look, and it must hold 60 frames a second on integrated graphics at a sensible setting.

## What we take from the kit

| From the kit | What happens to it |
|---|---|
| Snow, road and ice shading, forest, rocks, mountains, sky | Kept. Rebuilt to follow a curved road |
| Car model, paint, wheel spray | Kept |
| Car physics (grip, slides, jumps) at 120 steps a second | Kept, then tuned for corners |
| The automatic driver (`pilot`) | Kept. It becomes our test driver and sets the medal times |
| Effects chain (shade, light beams, blur, film grade) | Kept. Driven by a quality setting |
| Engine sound made in code | Kept, extended |
| The twelve on/off switches as gameplay | Dropped. They become Low / Medium / High / Ultra |
| The 49 second film mode and its recorded race | Dropped |
| Three rival cars on the road | Dropped. Ghosts replace them |

The kit's page says its code, car, snow and sound may be used and changed freely. three.js is MIT, the Inter typeface is OFL, the sky picture is CC0 from Poly Haven. We credit all of them.

## Who it is for

- Someone who clicks a link from the portfolio and gives it two minutes. It has to be fun inside those two minutes.
- Someone reading the repository. The interesting parts for them are the curved-track engine, the pace-note generator and the repeatable physics.

## Not in version 1

Saying no to these is what keeps the project finishable.

- Multiplayer and online leaderboards (designed for, not built: see 03, ghosts)
- Car damage, repairs, tuning, more than one car
- Career mode, unlocks, money
- A track editor with a screen. Stages come from a small description file
- Phones and touch screens
- Music
