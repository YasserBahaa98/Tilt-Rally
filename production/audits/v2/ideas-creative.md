# Tilt Rally v2: creative ideas (theme, modes, signature look)

Creative-director pass, 2026-12-07. This is new direction, not polish: nothing here repeats [BACKLOG.md](BACKLOG.md).
Read for it: game brief Keep/Avoid, BACKLOG, art-direction §1, `src/tracks/index.ts`, `src/sim/items.ts`,
`src/sim/vehicles.ts`, and baseline screenshots (title, coast-4p, battery-1p-a, gearworks-1p-b).

**Owner's rules, applied throughout:** $0 (Cloudflare free tier). Everything is made in code. Cartoon look. Original
designs only, no Nintendo IP or lookalikes. No wind-up, toy or pastel themes. The Wii-Phone package is not changed;
the game only sends layouts and sounds. Assist driving is not touched. Budget: 4 players average 12 ms or less on a
UHD 770. Party game for mixed skill levels; audio usually plays from the phones.

**Unverified assumption:** several ideas send new phone layouts (vote buttons, a role pad). The brief says the game
"sends its own controller layout", but I have **not** checked what layouts the package accepts. Check this first.

---

## 1. Theme

### Is the current world coherent? Partly. The look holds together, but the names and premise don't.
- **The look holds together.** All four courses share chunky toon shapes, red and white kerbs, ink outlines and
  helmeted drivers. They read as one game.
- **The names still carry the old toy theme.** *Clockwork* Coast, *Battery* Boulevard, *Snowglobe* Summit and
  *Gear*works are toy-box words: wind-ups, batteries, a snow globe. The owner has ruled that theme out, and the ratchet
  at GO (BACKLOG 0.6) is the same leftover. On screen, Coast has no clockwork and Battery is a neon city, so the names
  promise something the courses don't deliver.
- **There is no reason to race.** The title says "Island Grand Prix" and shows floating cone islands with palm trees,
  but the game never uses that idea again. There are no teams or characters: the six drivers are colour swatches. Who
  is racing, and why?
- **Verdict:** the art is about 70% of a world, but the fiction is missing. A unifying theme costs little, because
  the floating islands already on the title screen are a premise waiting to be used.

### Direction A (recommended): "Skyward Isles Grand Prix"
- **World:** an archipelago of floating islands above an endless sea of clouds. Each island has its own climate: a
  surf coast, a neon night city, an ice peak and a volcano foundry. The four current courses fit **without any
  geometry change**.
- **Reason to race:** each year the island crews race for the **Skyward Cup**. The winning island hosts next year's
  festival, and its flag flies on every course.
  - In a cup, the races become a tour: a short ferry-blimp wipe between islands doubles as the loading screen
    (pairs with C4).
- **Characters and teams:** six island crews, one per kart. Each crew has a name, an emblem, a two-colour livery and a
  helmet visor shape, so a non-gamer can say "I'm the Lava crew".
  - Suggested crews: Buggy = Surf Crew; Hot Rod = Foundry; Zip = Couriers; Hover = Frost; Brick = Dockers;
    Moto = Night Riders.
  - Emblems are simple vector shapes made in code (wave, anvil, bolt, snowflake, anchor, moon). They are original and
    easy to read at 80 px.
- **Course renames (proposed, owner's call):** Clockwork Coast → *Surfbreak Coast*. Battery Boulevard →
  *Neon Boulevard*. Snowglobe Summit → *Frostcap Summit* (the dome is cut or reframed as an ice-crystal crown).
  Gearworks Volcano → *Foundry Volcano* (keep the gears; a foundry has machines).
  - This touches the strings in `src/tracks/index.ts` and nothing in the sim.
- **Visual signature:** every horizon ends in a **cloud sea**, with other islands floating in the distance. Each
  course has a view of the next one.
  - It replaces the "rounded cubes on the horizon" problem (art F5/F12) with a backdrop that is cheap and has a
    theme.
- **What changes on screen:**
  - The far backdrop becomes a cloud plane and 2–4 distant island silhouettes (low-poly, fogged, no shadows).
  - Crew emblems appear on the helmet, the bonnet and the HUD name plate.
  - Bunting and flags appear in crew colours at the start and finish.
  - The title screen shows the islands; the cup shows a tour map.
  - The renames.
- **Fit:** strengthens "grown-up cartoon". It is not a toy theme and not pastel, and it looks like no known kart
  series.

### Direction B: "Rally Live", the race as a cartoon TV broadcast
- **World:** the courses stay as they are. The frame is a live TV show: two code-voiced commentator lines are cut
  (no voice), but the show still has a broadcast graphics package.
  - Lower-third name straps, a "LIVE" bug, replay wipes with a show logo.
  - Drone-cam angles on the photo finish and podium.
  - Fictional sponsor boards made in code.
- **Reason to race:** ratings. The crowd meter reacts to tricks and hits.
- **What changes on screen:** the presentation layers only (wipes, straps, replays, results). It overlaps C4–C6 and
  restyles them.
- **Weakness:** it explains why people watch, not where the world is. It doesn't fix the toy names or the empty
  horizons. Use it as A's presentation layer (the Skyward Cup is broadcast), not as the world.

**Recommendation: A, with B's broadcast trimmings for results and replays.** The floating islands are already
on screen and the cloud sea solves a backdrop problem. Crews also give mixed groups an identity to cheer for ("Frost
won again!").

---

## 2. New features and modes (ranked, 15)

Effort: S (hours), M (a day or two), L (more). Perf risk is per the UHD 770 gate.

1. **Sky Crew: jobs for players who have finished or are knocked out.**
   - **Pitch:** the moment you cross the line, your phone becomes a Sky Crew pad. You steer a small blimp over the
     course with tilt and drop item capsules or a cheer boost onto racers still on track: one drop every 6 s, shown
     in your colour.
   - **Why it's fun:** it removes a dead minute on the sofa. The winner stays involved, and the trailing players get
     help, or chaos, from their friends.
   - **Phone use:** tilt aims the blimp, a tap drops. A new layout, sent by the game.
   - **Cost:** M; perf risk low (one small mesh).
   - **Depends on:** the phone layout check. Also feeds Elimination (#5) and Relay (#14).
2. **Team races (2v2, 3v3, 2v2v2).**
   - **Pitch:** crews pair up and points pool: 1st through 6th all score for the team, and team colours ring the
     karts.
   - **Why it's fun:** this is the strongest leveller for mixed skill. A beginner's 4th place still beats the other
     team's 5th, and your items don't hit teammates.
   - **Phone use:** the team colour sits behind the phone's layout. Optionally, a "pass item" button hands your held
     item to the nearest teammate.
   - **Cost:** S–M (scoring, friendly-fire filter in `stepShots`, HUD); perf risk none.
   - **Depends on:** crews (theme A) make the teams legible.
3. **Wildcard Cup: rule cards voted on phones.**
   - **Pitch:** before each cup race, three cards appear on the TV and every phone votes. Examples: *Mirror*,
     *Nitro Only*, *Double Items*, *Heavyweights* (all karts weigh 1.8), *Low Gravity Jumps*, *Night Run*,
     *Last Place Starts First*.
   - **Why it's fun:** variety without new courses, plus a laugh and a shared decision before each race. Each card
     is a modifier on existing systems; `ODDS` and `VEHICLES` are already data.
   - **Phone use:** a three-button vote layout.
   - **Cost:** M (6–8 cards, S each after the frame); perf risk none, except *Night Run* (reuse the Battery lighting
     path).
   - **Depends on:** #8 for *Mirror*.
4. **Cup awards and a stats reel.**
   - **Pitch:** after the podium, 4–6 award cards go to different players: *Drift King*, *Most Hits Landed*,
     *Punching Bag*, *Comeback* (most places gained), *Clean Racer* (fewest falls), *Air Time*.
   - **Why it's fun:** everyone leaves with something, which is a party-game staple. Last place laughs instead of
     sulking.
   - **Phone use:** each award plays a fanfare on the winner's phone.
   - **Cost:** S–M; perf risk none. Counters mostly exist already (hits, tricks, near misses, drift tiers).
   - **Depends on:** C6 results staging.
5. **Elimination: "Last Off the Island".**
   - **Pitch:** a 5-lap race in which the last kart at each lap line drops into the clouds and joins the Sky Crew
     (#1).
   - **Why it's fun:** clear, loud stakes every lap, and the eliminated players immediately get a job that affects
     the survivors.
   - **Phone use:** the switch to the Sky Crew pad.
   - **Cost:** S once #1 exists.
   - **Depends on:** #1.
6. **Per-player handicap.**
   - **Pitch:** in the garage, each seat picks *Rookie*, *Regular* or *Pro*.
     - Rookie gets a 1 s head start and item odds from one bucket further back.
     - Pro starts 1 s late and gets front-bucket odds.
   - **Why it's fun:** a seasoned gamer and a first-timer can have a close race honestly, with no hidden rubber band.
   - **Phone use:** the badge shows on the phone.
   - **Cost:** S (start offsets plus a bucket shift in `rollItem`); perf risk none.
   - **Note:** this is not assist driving and does not touch it.
7. **Horns and taunts from your phone.**
   - **Pitch:** a horn button. Each crew has a distinct code-made horn that plays **from your phone**, matching how
     the owner plays audio, and a small emote pops above your kart on the TV.
   - **Why it's fun:** cheap, constant sofa banter. You honk at the person next to you.
   - **Phone use:** a new button that plays a phone sound.
   - **Cost:** S, if the layout allows a spare button; perf risk none.
   - **Depends on:** a rate limit so the TV isn't spammed (see BACKLOG 0.5).
8. **Mirror courses.**
   - **Pitch:** every course is flipped left to right, which doubles the course list.
   - **Why it's fun:** drift muscle memory resets, and it costs no art.
   - **Phone use:** none.
   - **Cost:** S–M (negate the lateral axis in the track def; check that alternate routes and the Gearworks pit stay
     sane); perf risk none.
   - **Depends on:** nothing. It also unlocks the *Mirror* rule card.
9. **Tilt mini-games between cup races (30 s, while the next course loads).**
   - **Examples:**
     - *Balance Beam*: keep a marble centred on a rolling plank by tilting.
     - *Pump It*: shake the phone to inflate your crew balloon.
     - *Quick Draw*: flick when the light flashes.
   - **Prize:** the winner gets a pole-position start.
   - **Why it's fun:** it's the Wii-remote heritage of the controller, and it hides loading and shader warm-up.
   - **Phone use:** all of it.
   - **Cost:** M per game, so start with one; perf risk low (a simple scene).
   - **Depends on:** C4 wipes; tilt and flick data already reach the game.
10. **Time of day and weather variants.**
    - **Variants:** *Sunset Coast*, *Storm Coast* (rain streaks, lightning flashes), *Blizzard Frostcap*, *Ashfall
      Foundry*.
    - **Why it's fun:** a familiar course feels new, and each variant is a screenshot moment.
    - **Phone use:** a thunder rumble on the phones.
    - **Cost:** M; perf risk M, so particles are High-only or capped per view. A2's code-built colour grades and
      lighting moods do most of the work.
    - **Depends on:** A1, A2, A7.
11. **Ghost time trial and course records.**
    - **Pitch:** solo or hot-seat. Race your best lap's ghost; each course has a local top 5 with crew emblem and
      name.
    - **Why it's fun:** a pre-party warm-up for one person, and a "beat my time" challenge between sessions.
    - **Phone use:** a phone sound when you're ahead or behind at each split.
    - **Cost:** M (the photo-finish Recorder already captures state; store laps in localStorage); perf risk low (one
      transparent kart).
    - **Depends on:** player profiles (name and crew saved locally).
12. **Unlocks: livery patterns, emblems, horns and trails earned from cup trophies.**
    - **Pitch:** cosmetics only, all made in code: stripes, flames, checks, and trail colours.
    - **Why it's fun:** a reason to play another cup, without any power creep that would punish beginners.
    - **Phone use:** the unlock fanfare plays on the phone.
    - **Cost:** M; perf risk none.
    - **Depends on:** profiles in localStorage. Free, with no server.
13. **Weekly Challenge Seed.**
    - **Pitch:** the date picks a course, a rule card, a kart and an item seed; everyone races the same challenge.
    - **Why it's fun:** the same course and rules every week, so there's something to compare.
    - **Phone use:** none special.
    - **Cost:** S without a server (a date hash); a shared online board would need Cloudflare free KV, M, optional.
      Perf risk none.
    - **Depends on:** #3 and #11.
14. **Relay.**
    - **Pitch:** teams of two share one kart, swapping drivers each lap at a pit gate. The waiting partner plays Sky
      Crew.
    - **Why it's fun:** it fits odd player counts and pairs beginners with experts.
    - **Phone use:** control moves between phones.
    - **Cost:** M; perf risk none (fewer views).
    - **Depends on:** #1 and #2.
15. **Arena mode: "Balloon Brawl" on a floating island.**
    - **Pitch:** each kart carries three crew pennants; item hits knock off one each.
    - **Why it's fun:** items are already the funniest part of the game.
    - **Cost:** L, a new map and rules.
    - **Flag:** the brief lists battle mode as **out of scope (later)**. This needs the owner's decision.

---

## 3. Signature looks (beyond the backlog, 8)

1. **Cloud sea edge.** Every horizon falls away into a sunlit cloud layer, with distant islands.
   - This alone makes a screenshot say "Tilt Rally".
   - Cost 0–L: one fogged plane and a few silhouettes; it replaces existing backdrop instances.
2. **Crew-colour tyre paint.** Drifts leave marks tinted in the driver's colour that fade over about 20 s.
   - Late in a race, the corners show where the fight happened.
   - Cost L: reuse the existing ribbons with a cap per kart.
3. **Ink halftone shading on karts and props only.** The toon shadow band becomes a fine comic halftone, never on the
   road (art F4 already flags dot patterns there).
   - Cost L: a few shader instructions on the outline/toon pass.
4. **Comic impact stamp.** A big hit or ring-out freezes the victim's view for one frame inside a jagged ink border,
   with a code-drawn onomatopoeia in the crew colour ("KRAK", "FWOOMP").
   - It builds on B1's hold; it doesn't replace it.
5. **Crew emblems everywhere.** Helmet decal, bonnet roundel, a giant flag at the start, and banners at corners
   recoloured to the current cup leader's crew.
   - The world visibly reacts to who is winning.
6. **Postcard results.** The photo-finish frame or the best trick is auto-captured, with a stamped border, the
   course's island postmark and the date, and shown on the results screen.
   - It's the screenshot people take a phone photo of.
   - Cost: one render-to-texture at the finish, off the race clock.
7. **Boost ink trail.** Boost exhaust is a thick, tapered cartoon smear in the crew colour, outlined in ink, not a
   particle cloud.
   - It extends B2 and A5 into a shape language of its own.
8. **Island undersides.** Where a track edge drops away (cliff path, catwalk, pit), you see the rocky, rooted
   underside of the island hanging over clouds.
   - It makes falls read instantly and sells the world.
   - Cost: a few meshes, High-only if needed.

---

## 4. Top 5 to build in v2, in order

1. **Sky Crew roles (#1).** Fixes the biggest party-game problem, players waiting with nothing to do, and enables
   Elimination and Relay.
2. **Team races (#2).** The cheapest strong leveller for mixed-skill groups.
3. **Theme A pass: renames, crews and emblems, cloud sea (§1, looks 1 and 5).** It gives the game an identity and
   removes the leftover toy theme, mostly with renames and cheap backdrops.
4. **Wildcard Cup rule cards (#3).** Weeks of variety from data the game already has, plus a shared vote on the
   phones.
5. **Cup awards and stats reel (#4).** Everyone leaves the sofa with a win. It's S–M and the data mostly exists.

The next two are handicap (#6) and phone horns (#7); both are S and could ride along with any of the above.
