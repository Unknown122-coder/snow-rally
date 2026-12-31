# Snow Rally

A stage rally game for the browser: one car, one snow stage, the clock, and a co-driver who reads the road.

Status: **milestone 2 of 7**. The road really turns now, hairpin included. The clock, splits and ghost come next.

## Run it

```
npm install
npm run dev            # play at http://localhost:5173
npm test               # the game's core, in Node
npm run test:browser   # the built game in a real browser (Windows, needs a graphics chip)
```

Arrow keys or WASD to drive, Space for the handbrake, R to get back on the road, M for sound. Keys 1 to 9, 0, - and = switch the twelve graphics effects, E hides their list.

## Blueprint

1. [Concept](docs/01-concept.md): what the game is and what it is not
2. [Game design](docs/02-game-design.md): stages, rules, pace notes, ghosts, controls
3. [Architecture](docs/03-architecture.md): tools, layout, the curved-road engine
4. [Roadmap](docs/04-roadmap.md): eight milestones
5. [Decisions and risks](docs/05-decisions-and-risks.md): fourteen choices with defaults
6. [Measurements](docs/06-measurements.md): how it compares with the kit, and how fast it is

## Credits

Built on a rally kit whose code, car, snow and sound were made by Claude Opus 5.6 and may be used and changed. three.js is MIT licensed, the Inter typeface is OFL, the sky is from Poly Haven (CC0).
