# 05 · Decisions and risks

## Decisions

Approved 2026-12-31 with all defaults, except 11: GitHub Pages instead of Vercel.

| # | Decision | Default | The other option |
|---|---|---|---|
| 1 | Name | Snow Rally, as a working title | Pick a name now |
| 2 | Kind of game | Alone against the clock and ghosts | Keep rival cars on the road |
| 3 | The road | New curved-road engine, hairpins possible | Keep the kit's nearly straight road (much less work, much less game) |
| 4 | Stages in version 1 | Five, fixed | Three to ship sooner, or add a daily stage |
| 5 | Pace note numbers | 1 slowest, 6 fastest | The reverse (some real crews use it) |
| 6 | Co-driver voice | The browser's built-in voice | Recorded clips made once with a better voice |
| 7 | Hitting trees and rocks | Solid, you stop, no damage | Drive through them, as in the kit |
| 8 | Reset penalty | None beyond the standing start | Add 5 seconds |
| 9 | Conditions | Sunset, night, snowfall | Sunset only for version 1 |
| 10 | Language and tools | Plain JavaScript, Vite, Vitest, Playwright | TypeScript |
| 11 | Hosting | **GitHub Pages**, no server | Vercel |
| 12 | Repository | Private on GitHub until M3, then public, MIT. On a free account GitHub Pages needs the repository to be public, so it must be public by M7 | Public from the start, or stay private |
| 13 | Speed target | 60 fps on this laptop on Medium | A weaker or stronger machine as the yardstick |
| 14 | Controls | Keyboard and gamepad | Add touch |

## Risks

| Risk | How likely | What we do |
|---|---|---|
| The curved road takes much longer than planned. The z coordinate is assumed in the ground, the shaders, the physics and the camera | Medium | It is M2, straight after the baseline. Fallback road defined in 03. Decision point at the end of M2 |
| The curved-road ground is slower to draw than the kit's single strip, on integrated graphics | Medium | M1 records the kit's numbers. M2 must stay within 10%. Ground far from the road is where to save |
| The kit's shaders break when moved, because they are dense and hook into three.js internals | Medium | three.js pinned to the kit's version. Side-by-side pictures in M1 before anything changes |
| The browser voice sounds poor, starts late, or differs between browsers | High | Icons carry the notes fully. Recorded clips are the upgrade (decision 6) |
| Runs do not replay identically across browsers | Certain, in small ways | Ghosts store positions. Replay-checking is left for a future leaderboard |
| The first load is about 11 MB | Certain | Loading screen with progress. GitHub Pages only lets browsers cache files for about ten minutes, so repeat visits re-check them. Shrinking the sky and car files is M7 work if needed |
| Generated stages are dull or unfair | Medium | Generate, then tune by hand. The automatic driver's time and the note sheet show problems early |
| Scope creep | Medium | The four pillars in 01 and the "not in version 1" list |

## Not yet verified

To be plain about what this blueprint rests on:

- Speed on this laptop is only measured on battery so far (see 06). The plugged-in numbers are still missing.
- The "about 20 degrees" and "about 2 g" figures are worked out from the kit's formulas, not measured.
