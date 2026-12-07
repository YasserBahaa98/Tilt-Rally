# v2 Ideas: Driving and Balance

**Date:** 2026-12-07 · **Branch:** v2 · **Scope:** `src/sim/{kart,vehicles,items,race,input}.ts` (sim only, no edits made)
**Bounds respected:** DRIFT_EASE 0.4, SPEED_UNDERSTEER 0.62, the lava rules (GUARD 3, GUARD_ACCEL 0.5, LONG_GAP 30) and
`applyAssist` are not touched by any proposal. Nothing here makes the basic drive (gas plus tilt) harder.

## Method

Throwaway scripts under the session scratchpad (`balance/laps.ts`, `race.ts`, `hit.ts`), run with
`node --experimental-strip-types`, importing the real sim. They were not committed. Everything is deterministic.
- **Lap times:** `stepKart` + `autopilot(k, t, VEHICLES[id], 0)` (main route, no hazards, no other karts), 3 laps from a
  standstill at s = 0. "Flying" = lap 3; "first" = lap 1 including the standing start.
- **Races:** `Race` with 6 autopilots, one of each vehicle, the grid rotated by seed, `branchPick` routes, hazards on.
  Seeds 1–12 × 4 courses = 48 races, run with and without items. Items are fired as soon as the roulette ends (orbs forward).
  A lead change counts only if the old leader had held the lead for more than 1 s.
- **Costs:** a straight test track (`test/helpers.ts straightTrack`), at top speed for 8 s, compared with a clean run.
- **Caveat:** the autopilot is a weak proxy for a player. It drifts about 3 times in 3 laps and fires items blindly.
  Lap times measure grip driving, and the race numbers are a **lower bound** on what items and drifting do.

## 1. The handling model

A kart is a point on the track surface, stepped at 60 Hz. **Speed:** with gas, it accelerates at `accel × max(0.15, 1 − v/top)`.
Top speed is a product of caps: offroad ×0.45, boost ×1.35, EMP ×0.6, Surge ×0.8, belt or magnet ×1.15, slipstream ×1.08.
Above a cap the kart slows only by coasting drag (7 m/s²), so leaving the road or losing a boost bleeds speed gently.
**Turn:** the rate is `turn × steer × grip`, where grip drops to (1 − 0.62) at top speed (SPEED_UNDERSTEER). So fast corners
need a lift or a drift. **Drift:** press Drift while steering above 10 m/s. Over 0.4 s it eases in to a fixed arc with
`1.15 × v.drift` turn and only 0.2 understeer. Charge builds at 1–1.5×/s (more with more steer).
Tiers are at 0.6, 1.3 and 2.2 s, and releasing on the gas gives 0, 0.5, 0.9 or 2.0 s of boost. A wall hit ends the drift.
**Boosts** (pads 0.8 s, Nitro 1.2 s, trick landing 0.9 s, start 1.2 s, near miss 0.4 s) all use `max()`, so they never add up.
A boost raises the cap ×1.35 and doubles accel. It gives no instant speed: the gain comes through the vehicle's own accel.
**Slipstream:** tucked 3–16 m behind another kart at more than 15 m/s for 0.6 s raises the cap ×1.08.
**Bumps** only separate positions (the lighter kart moves more). There is no speed transfer and no spin.
**Hits** spin you for 1 s at speed ×0.3, then ×0.96 per tick, which is about 2.6% of top: in effect a **full stop**.

## 2. Vehicle balance (measured)

Flying-lap seconds, autopilot, main route:

| Course (m) | Buggy | Hot Rod | Zip | Hover | Brick | Moto | Spread |
|---|---|---|---|---|---|---|---|
| Clockwork Coast (1181) | 34.80 | 35.33 | 35.05 | 35.82 | 35.20 | **33.85** | 5.8% |
| Battery Boulevard (965) | 29.43 | 29.72 | 29.47 | 30.27 | 29.57 | **28.57** | 5.9% |
| Snowglobe Summit (930) | 28.40 | 29.25 | 28.50 | 29.60 | 29.40 | **27.38** | **8.1%** |
| Gearworks Volcano (861) | 23.77 | **22.75** | 24.22 | 23.73 | 23.27 | 24.02 | 6.5% |

The standing first lap costs Hot Rod, Hover and Brick 1.3–2.6 s more than Zip. No vehicle fell or respawned on any course.

Measured cost of one setback (seconds lost against cruising, straight track):

| | Buggy | Hot Rod | Zip | Hover | Brick | Moto |
|---|---|---|---|---|---|---|
| 0 → 95% top | 5.4 s | 8.3 s | 3.7 s | 6.3 s | 10.0 s | 5.2 s |
| One item hit | 2.95 s | 3.85 s | **2.29 s** | 3.24 s | **4.23 s** | 2.88 s |
| Tier 1 / 2 / 3 drift boost (m gained) | 2 / 6 / 23 | 1 / 4 / 16 | 3 / 9 / 28 | 2 / 5 / 20 | **1 / 3 / 12** | 2 / 6 / 23 |
| 6 s of slipstream (m gained) | 16 | 17 | 16 | 16 | 16 | 16 |

Race results from the 48 six-kart races:

| | Lead changes per race (after lap 1) | Hits per race | First to last | Wins | Last place |
|---|---|---|---|---|---|
| Items on | 3.35 (1.23) | 10.9 (6 re-hits while spinning) | 13.4 s | Moto 22, Zip 17, Buggy 6, Hot Rod 2, Hover 1, Brick 0 | Brick 17, Hot Rod 15, Hover 10 |
| Items off | 3.00 (1.13) | 2.4 (hazards) | 10.1 s | Moto 34, Zip 8, Buggy 4, Hot Rod 2 | Hot Rod 20, Hover 18, Brick 10 |

**What it says:**
- On a solo lap the roster looks balanced: every kart is within 6–8% of the best. In a race it is not.
- **Moto is the best pick on 3 of 4 courses.** Its only cost is weight 0.6, and weight does nothing for speed today.
- **Hot Rod, Brick and Hover are the bottom three in 45 of 48 races** without items. The standing start, traffic and every
  slow-down favour high accel.
- **Items make this worse.** A hit is a full stop, so it costs Brick almost twice what it costs Zip (4.2 s against 2.3 s).
- **Boosts are also accel-weighted.** The same tier-3 boost gains Zip 28 m and Brick 12 m.
- So "heavy and fast" is a trap, and Hot Rod is only a real choice on Gearworks.
- **Tiers 1 and 2 are almost worthless.** They gain 1–9 m, about 0.03–0.25 s. Only tier 3 pays, so the "payoff builds
  through drift tiers" promise in the brief is not felt below tier 3.
- **Items barely move the lead:** with blind autopilot use, lead changes rise only from 3.0 to 3.35 per race.

**EMP before the Gearworks pit (confirmed).** The kart drives at the pit on autopilot, and its top speed is EMP'd (×0.6, 1.5 s)
when it is D metres before the near lip (567 m):
- **Zip** falls into the lava at D = 30 and 40 m.
- **Buggy** falls at D = 40 m.
- **Hot Rod** never falls.
- At D = 0–20 m or 60 m and more, every kart clears the pit.

The window is about 0.3–0.5 s wide, just before the run-up pad (537–545 m), and a Zip or Moto racer falls in it every time.

## 3. Proposals, ranked

Each one is a constant or a few lines in the sim, so it can be tuned from the existing constants. "Test" means re-running the
scratchpad harness (worth promoting to `test/balance.test.ts`) and comparing it with the tables above.

**1. A hit slows you instead of stopping you.**
- **Change:** in `stepKart`'s spin branch (`kart.ts`, `k.speed *= 0.96`), floor the speed at `HIT_FLOOR = 0.35 × v.top`
  instead of letting it decay to zero. Keep `hitKart`'s ×0.3.
- **Effect (estimated):** a hit costs about 1.2–1.8 s instead of 2.3–4.2 s, and the Brick-to-Zip gap shrinks from 1.9 s to
  about 0.6 s. Heavy karts become viable in item races, and beginners, who get hit most, lose less.
- **Risk:** items feel weaker. Raise their frequency (proposal 10) if so. The lava restart from a stop is a separate path
  and is untouched.
- **Test:** `hit.ts` loss per vehicle, with a target spread of 0.8 s or less. Then `race.ts`, with a target of every vehicle
  winning at least 3 of 48.

**2. Hit immunity after a spin.**
- **Change:** add `KartState.immune`, set to 1.0 s when the spin ends. Check it in `hitKart` and in the EMP/Surge branch of `race.ts use()`.
  Do not reuse `guard`, which also halves acceleration (a lava pin).
- **Effect:** ends chain-stuns. There were 6 re-hits while spinning in 48 blind-fire races, and real mine fields will cause more.
- **Risk:** none for beginners.
- **Test:** a unit test that a second orb during the spin and within 1 s after it does nothing.

**3. Every drift tier is felt: an instant speed kick.**
- **Change:** when the mini-turbo fires (`kart.ts` drift release), also set
  `k.speed = Math.max(k.speed, v.top * (1 + KICK[tier]))` with `KICK = [0, 0.04, 0.08, 0.12]`. Keep TIER_BOOST.
- **Effect (estimated):** tier 1 gains about 6 m and tier 2 about 14 m, roughly flat across vehicles, so the payoff now
  rises through the tiers. It also partly fixes the accel-weighting.
- **Risk:** speed over the cap bleeds at the 7 m/s² drag, so the kick fades in about 0.5 s. That is intended. Charge rules
  are unchanged, so beginners are not affected.
- **Test:** the straight-track gain per tier, with a target of tier 1 ≥ 5 m and tier 3 / tier 1 ≤ 4×. Keep
  `thrill.test.ts:93` (tier 3 ≥ 2 × tier 2) passing.

**4. Make the fast-heavy karts viable from the start.**
- **Change:** accel Hot Rod 12.5→14, Brick 10→12, Hover 15.5→16.5.
- **Effect (estimated):** recovers about 0.6–1.2 s on lap 1. `vehicles.test.ts` (accel spread ≥ 2×) still passes, at 25/12 = 2.08.
- **Risk:** less contrast in the garage bars.
- **Test:** `race.ts` with items off, with a target of no vehicle last in more than 30% of races (today Hot Rod is last in 42%).

**5. Weight matters in bumps.**
- **Change:** in `race.ts bump()`, when the karts' closing speed along the contact normal is over 3 m/s, the lighter kart
  loses `8% × (w_heavy/w_light − 1)` of its speed, capped at 15%, and gets a sideways shove of `k.slip += ±4 × w_ratio`. The
  heavier kart keeps its speed. Guarded karts still pass through.
- **Effect:** Brick's weight 1.8 finally buys something, and Moto's and Zip's 0.6 is a real cost. Packs feel physical.
- **Risk:** a beginner in a light kart gets bullied. Keep the cap low and show it with the existing shake.
- **Test:** a unit test of Brick into Moto side by side at 30 m/s: Moto loses no more than 15% and Brick loses nothing.

**6. Bring Moto back.**
- **Change:** grip 1.12→1.05, or turn 2.9→2.75. Do this only after proposal 5, which may be enough on its own.
- **Effect (estimated):** Moto's flying lap drops to about the Buggy's.
- **Risk:** its "sharp handling" identity dulls. Prefer the grip change, which keeps the turn-in.
- **Test:** `laps.ts`, with a target of no vehicle best on 3 or more courses and a spread of 7% or less on every course
  (Snowglobe is 8.1% today).

**7. An EMP no longer sends you into the Gearworks lava.**
- **Change:** in `stepKart`, `if (zone === 'boost') { k.boost = …; k.slow = 0; }`, so a boost pad shakes off an EMP.
- **Effect:** the confirmed 30–40 m window closes, because the run-up pad is 22–30 m before the lip. The lava pins stay as they are.
- **Risk:** EMPs are slightly weaker near pads.
- **Test:** promote the `race.ts` EMP sweep: no LAVA for any D on any vehicle.

**8. Slipstream slingshot.**
- **Change:** in `race.ts slipstreams()`, when a kart with `draft ≥ DRAFT_ON` pulls out (not tucked this tick), give it
  `boost = max(boost, 0.5)`, at most once every 3 s per kart (reuse `draftAt`). Also skip finished karts as tow sources
  (game-feel #4).
- **Effect:** turns the 16 m, invisible pull into a clear overtaking move. There is a lot of side-by-side in a 6-kart pack.
- **Risk:** two karts swapping places over and over. The cooldown handles it.
- **Test:** a unit test (the follower tucks for 1 s, steers out, and gets boost 0.5), and lead changes in `race.ts` should rise.

**9. Boost chaining.**
- **Change:** drift, trick and near-miss boosts add instead of `max()`: `k.boost = Math.min(2.5, k.boost + TIER_BOOST[t])`.
  Pads and Nitro keep `max()`.
- **Effect:** drift into a jump trick into a drift becomes a skill line. Today a tier-2 fired during a pad boost is mostly wasted.
- **Risk:** stacking near the 2.5 s cap. The ×1.35 top speed cap still limits speed.
- **Test:** a unit test that a pad followed by a tier 2 leaves boost at 0.8 + 0.9 minus the elapsed time.

**10. Fairer front-runner items.**
- **Change:** `ODDS.front` becomes `{ nitro: 3, orb: 3, mine: 3, shield: 2, drone: 1 }`, and `SHIELD` goes from 8 to 5 s.
- **Effect:** the leader gets fewer 8 s shields that also block EMP and Surge, so it defends less automatically.
- **Risk:** low. It is data only.
- **Test:** `items.test.ts` odds checks, then lead changes after lap 1 in `race.ts` with a player-like policy (hold the
  item until within 30 m of a target).

**11. A leader drone from the back bucket.**
- **Change:** in `race.ts use()`, a drone fired by a kart in the `back` bucket targets place 1, not the kart just ahead.
  It uses the existing Homing Drone, so there is no new item.
- **Effect:** a real comeback tool. Only the back third gets it.
- **Risk:** the classic "punish the leader" resentment. See decision B.
- **Test:** a unit test of the drone's target from the back bucket, and lead changes per race.

**12. One signature trait per vehicle**, each a single multiplier in `VehicleStats`:
- **Zip:** drift charge ×1.15. It reaches tier 3 sooner, its boost kart identity.
- **Hot Rod:** slipstream cap 1.12 instead of 1.08, a drafting specialist.
- **Hover:** ice grip 0.7 instead of 0.45, so it floats on Snowglobe ice.
- **Brick:** EMP lasts half as long, so it shrugs things off.
- **Moto:** trick boost ×1.3, the stunt bike.
- **Buggy:** none, the honest baseline.

These give each kart a course where it shines, rather than only stat bars. **Risk:** six small rules to explain. Show them as
one line in the garage. **Test:** per-trait unit tests, plus `laps.ts`/`race.ts` re-runs.

**Not proposed:** a harsher offroad penalty. Offroad bleeds speed at only 7 m/s², so shoulder cuts are cheap. The autopilot
spends up to 763 ticks (13 s) per 3 laps on the shoulder. A harsher penalty would punish beginners most, so leave it. No
speed rubber-banding either: game-feel rightly keeps catch-up skill-neutral.

Suggested order: 7 and 2 (fixes), then 1, 3 and 4 together, re-measured, then 5 and 6, then 8 and 9, then 10–12.

## 4. Decisions for the owner

**A. Should boosts depend on the kart?** Today light, high-accel karts get up to 2.3× more from the same boost.
- Keep it: Zip and Moto are "boost karts".
- Flatten it with the speed kick (proposal 3): drifting pays the same in every kart.
- Recommended: flatten it, then give Zip its edge back through the drift-charge trait (proposal 12).

**B. How much should the back of the pack be able to hit the leader?**
- Odds only (proposal 10).
- Odds plus the leader drone (proposal 11).
- Or neither, to stay skill-forward.

The brief says "beginners still have a chance". The data says items alone barely change the lead.

**C. Should racing involve contact?** Weight-based bumps (proposal 5) make Brick a bully and packs physical. They can also
frustrate a newcomer in a Moto. Choose contact racing (capped at 15% speed loss), or keep bumps purely positional and balance
the roster through accel and traits instead (proposals 4 and 12).
