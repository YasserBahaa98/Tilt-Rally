# Milestone 2 report: fast, skilful, thrilling, grown-up

**Game:** https://tilt-rally.yasserb9898.workers.dev (version 0b5abf3a)
**Playtest:** [PLAYTEST-3.md](PLAYTEST-3.md)

## What shipped

| Step | PR | What |
|---|---|---|
| 1. Quick fixes | [Tilt-Rally#6](https://github.com/YasserBahaa98/Tilt-Rally/pull/6) | Lava pit, no wind-up keys, sharper fonts, mouse menus, Settings panel |
| 2. Controller layout per game | [Wii-Phone#5](https://github.com/YasserBahaa98/Wii-Phone/pull/5), [Tilt-Rally#7](https://github.com/YasserBahaa98/Tilt-Rally/pull/7) | The package lets each game send its own layout and sounds (validated in parsePad/parseHost); Tilt Rally's layout, Camera button and per-player phone sounds |
| 3. Camera, speed, handling | [Tilt-Rally#8](https://github.com/YasserBahaa98/Tilt-Rally/pull/8) | Faster karts, lower chase camera, four camera presets |
| 4. Grown-up look | [Tilt-Rally#9](https://github.com/YasserBahaa98/Tilt-Rally/pull/9) | Helmeted drivers, liveries, beach bars and boats, groomers and a cable car, a neon city, new logo |
| 5. Harder courses | [Tilt-Rally#10](https://github.com/YasserBahaa98/Tilt-Rally/pull/10) | An alternate route, narrows, a drift corner and a moving hazard on every course; updated maps and Tricky ratings |
| 6. Thrill | [Tilt-Rally#11](https://github.com/YasserBahaa98/Tilt-Rally/pull/11) | Slipstream, jump tricks, start boost, near misses, a bigger top drift boost, final-lap colour, photo-finish replay |
| Perf | [Tilt-Rally#12](https://github.com/YasserBahaa98/Tilt-Rally/pull/12) | Auto quality settles during the countdown; the world is never rebuilt mid-race |

Deployed: tilt-rally (above), plus wii-phone and wii-phone-server (step 2). Tests: Tilt-Rally 173 pass and tsc is clean; Wii-Phone 15 pass and typecheck is clean.

## Performance

UHD 770, Chrome `--force_low_power_gpu`, 1920×1080, deployed build, auto quality, autopilot seats, 45 s from 0.5 s after GO. The monitor runs at **144 Hz**. Each case was measured two ways:
- **vsync:** what players see. Frame times snap to 6.9 ms steps, so 14.5 ms means 2 refreshes.
- **uncapped:** `--disable-gpu-vsync --disable-frame-rate-limit`, which shows the true load.

All figures are in ms.

| Course | Players | vsync avg | vsync p99 | vsync max | uncapped avg | uncapped p99 | uncapped max | Quality used |
|---|---|---|---|---|---|---|---|---|
| Clockwork Coast | 4 | 11.8 | 14.5 | 48.6 | 10.6 | 15.3 | 41.5 | Low |
| Battery Boulevard | 4 | 11.2 | 14.5 | 20.9 | 10.0 | 25.8 | 33.2 | Low |
| Snowglobe Summit | 4 | 11.2 | 14.5 | 20.8 | 12.5 | 28.8 | 48.8 | Low |
| Gearworks Volcano | 4 | 11.1 | 14.5 | 21.0 | **14.6** | 31.2 | 32.9 | Low (vsync) / **High** (uncapped) |
| Clockwork Coast | 6 | 14.8 | 21.5 | 22.0 | 14.1 | 30.9 | 32.3 | Low, scale stepped to 75% |
| Battery Boulevard | 6 | 13.6 | 21.4 | 23.6 | 12.9 | 29.1 | 32.3 | Low |
| Snowglobe Summit | 6 | 14.2 | 21.5 | 34.2 | 13.5 | 29.2 | **150.8** | Low |
| Gearworks Volcano | 6 | 13.8 | 21.5 | 22.5 | 13.1 | 16.6 | 31.4 | Low |

**Against the bar:**
- **4 players, avg ≤ 12 ms:**
  - Met with vsync on every course.
  - Uncapped, met on 3 of 4 courses. Gearworks kept High at 14.6 ms (see ruling 20).
- **4 players, p99 ≤ 16.7 ms:**
  - Met with vsync (14.5 everywhere).
  - Not met uncapped (25.8–31.2 on 3 courses). Those spikes are single doubled frames from a saturated GPU queue, and they don't appear when frames are paced.
- **6 players, avg ≤ 16.7 ms:** met everywhere.
- **No mid-race hitch over 35 ms:** not fully met.
  - The real hitch is fixed: the High→Low world rebuild froze the race for 387 ms, 3.7 s after GO. It now happens before GO.
  - 4 of 16 runs still had one stall of 41–49 ms. One Snowglobe 6-player run had a single 151 ms stall, which didn't come back in two more 60 s runs.
  - Inside these stalls the game's own frame code ran for about 2 ms, so the time is spent outside it (GPU, compositor or browser). I couldn't pin it down; a trace slowed the page too much to catch one.
- **Warm-up draw:** kept.

## Rulings (each with what it costs if wrong)

1. **Item no longer counts as Gas for phones.** Cost: players who drove by holding Item must hold Gas.
2. **The camera choice is saved per seat (P1–P6).** Cost: someone new on a seat inherits the last person's camera.
3. **Roadside markers are studs and edge lines, not posts.** Cost: a little less sense of speed at the roadside.
4. **Gravity is scaled with speed², so jump arcs keep their shape.** Cost: less hang time than before in seconds.
5. **The livery atlas is 512 px on every quality.** Cost: a little more GPU memory on Low.
6. **The flick threshold (5 rad/s) is unchanged, and PLAYTEST-3 step 9 asks about it.** Cost: tricks may misfire or fail until it's tuned.
7. **The Wii-Phone AudioContext opens even for games without sounds.** Cost: a silent audio context on those phones.
8. **Phone hum plus sound cues add up to 4 relay messages a second.** Cost: a little more relay traffic on bad Wi-Fi.
9. **"Clockwork Coast" keeps its name.** It isn't "wind-up" wording, and the music files use it. Cost: rename later if you disagree.
10. **Drift corners were made by narrowing the road, not by moving track points (keeps Gearworks' pit fractions).** Cost: the corners are tight by width rather than by angle.
11. **Assist driving isn't route-aware (your call).** Cost: assisted players may be steered off an alternate route.
12. **lanes() allocations were left as they are.** Cost: a little garbage per tick.
13. **A fall from an alternate route respawns you on the main road.** Cost: you lose the route you chose.
14. **The autopilot lifts in the narrow corners instead of drifting.** Cost: dummies and finished karts are slow there.
15. **A flick is a trick in the air and the item on the ground. Keyboard trick keys need a fresh press.** Cost: a flick just before a jump lip fires your item.
16. **The SLIPSTREAM callout shows at most once per 3 s.** Cost: a quick second slipstream goes un-announced (the speed still applies).
17. **Near misses count only for hazards that are on the road.** Cost: none expected.
18. **The photo-finish replay plays when the whole race is done.** With 3+ racers that can be up to 30 s after the close finish. Cost: it may feel disconnected.
19. **Auto quality is decided in the countdown. A step to Low rebuilds the world before GO; later step-downs leave that for the next screen.** Costs:
    - The start bunch is heavier than racing, so a borderline machine may get Low it didn't need.
    - The first race on a slow machine freezes for about 0.5 s on "1".
20. **The governor keeps its 60 fps budget, not 12 ms.** With vsync, frame times equal the refresh interval, so headroom can't be measured. A 12 ms rule pushed every 60 Hz screen to Low in tests, so I reverted it. Cost: a machine at 13–15 ms keeps High, like Gearworks uncapped here. That's no missed frames on a 60 Hz TV, but less headroom than you asked for.
21. **p99 is judged with vsync on; uncapped numbers are reported too.** Cost: if you meant uncapped p99, 4 players misses the bar on 3 courses.

## Deferred minors

- Prop textures don't follow the anisotropy setting.
- After a mid-race step-down, `endRace` builds the Low world and a course change right after builds another (two hitches between screens).
- The replay `Recorder` clones every kart every tick (small, steady garbage).
- The 41–49 ms stalls outside game code (above), not diagnosed.
- On the 144 Hz monitor, 6-player vsync runs step all the way to 75% scale with a flat sea: frames 3 refreshes long count as slow. On a 60 Hz TV this shouldn't happen.

## Camera presets (choose which to keep)

| Preset | back | up | ahead | lookUp | fov |
|---|---|---|---|---|---|
| Standard | 7.2 | 3.2 | 7 | 1.1 | 64 |
| Far | 10.5 | 4.8 | 9 | 1 | 60 |
| Close | 4.8 | 2 | 4 | 1 | 66 |
| Bumper | −1.5 | 1.15 | 14 | 0.9 | 74 |

*back/up/ahead are metres from the kart; lookUp is the aim height above the kart; fov is degrees.*
