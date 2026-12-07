# v2 Audit: Sound and Music (Tilt Rally v1.0)

Audit only. Nothing in `src/` or `public/` was changed. Constraints respected: all SFX stay
code-synthesised (Web Audio), music stays the owner's six MP3s, the Wii-Phone package is untouched
(only the game-owned `LAYOUT.sounds` and the cue choice in `src/phone.ts` are in scope).

## 1. The audio system today

**Graph** (`src/audio/engine.ts:17-23`):
`music (0.55) ─┐` / `sfx (0.9) ─┴→ master (0.9) → DynamicsCompressor (thr -14, ratio 4, knee 10, atk 4 ms, rel 200 ms) → out`.
- Two buses only. No engine/world/UI/ambience split, no reverb send, no limiter.
- The one compressor is shared by music and SFX, so every hit or boost pumps the music. The spec's
  built-in makeup gain (about +6 dB at these settings) raises the quiet parts too. With a 4 ms
  attack there is no hard ceiling, so transients can still overshoot.
- Unlocked by the first click or key. `hidden()` suspends the context when the tab is hidden.

**Voices** (`src/audio/sfx.ts`):
- `tone()` and `noise()` are one-shot recipes. Each one builds an oscillator or looped noise
  buffer, a biquad, a gain envelope and, when panned, a new StereoPanner, and is garbage after it stops.
- All noise comes from one shared 1 s white buffer, read from a random offset.
- There is no randomisation of pitch or level, no voice cap, no cooldown and no priority. Every
  call plays.
- Palette: square, triangle and sine chiptune notes for cues, filtered noise for whooshes and impacts.

**Continuous voices per kart** (`race-audio.ts:22-26`, made lazily on the first update):
- engine: 2 oscillators, LP, gain, panner
- drift screech: noise, bandpass 2.2 kHz Q4, gain 0 to 0.06
- wind: noise, bandpass following speed

That is 3 per kart, so 18 running voices (about 54 nodes) with 6 players, all running even when
silent. They take about 70 `setTargetAtTime` calls per frame, which is cheap.

**Engine model** (`voices.ts:6-42`):
- Saw at f plus a square at f/2 (+7 cents) through a resonant LP (Q 3).
- Driven only by `|speed|/top`: f = 55 to 190 Hz, linear; cutoff 600 to 3200 Hz. Boost adds
  ×1.25 pitch, +900 Hz cutoff and +0.04 gain.
- Gain is divided by √karts, so 6 engines each play at about 0.41×.
- Throttle, gears, load, airborne state and vehicle identity are ignored (only `top` is read),
  so all six karts sound the same.

**Spatialisation** (`main.ts:361`):
- Each kart's voices get a fixed pan: its split-screen view's column centre × 0.7. With 1 view
  everything sits in the centre.
- No distance attenuation, no world-space position, no Doppler. Every kart is heard at full level
  all the time, wherever it is on the course.

**Event SFX** (`race-audio.ts:62-77`):
- The sim's 13 `RaceEvent` types (`race.ts:31-43`) map to SFX.
- Frame-polled extras:
  - countdown beeps (`:31-33`)
  - item-row whooshes (`:42`)
  - O(n²) pair check for pass whooshes (`:45-51`)
  - jump boing and land (`:52-53`)
  - roulette ticks every 4 sim ticks (`:57-58`)

**Music** (`music.ts`):
- The whole MP3 is decoded and looped with `src.loop = true` (`:61`). No `loopStart`/`loopEnd`.
- 1.2 s exponential crossfade between screens. Missing files fall back to silence and a retry
  after 30 s.
- One track per screen: title, 4 courses, results. `public/music/` holds only `.gitkeep` in the
  repo, so the files are local to the owner's machine.

**Ducking:** the only duck is music to 0.35 while `race.phase === 'countdown'` (`main.ts:549`,
`music.ts:44`).

**Final lap:** `playbackRate` 1.06 once the leader is on the last lap (`main.ts:550-551`). That
raises the music a full semitone (2^(1/12) ≈ 1.059) and glides into it over about 1 s.

**Phone** (`phone.ts`):
- 14 game-defined cues: go, pickup, fire, hit, spark1-3, boost, wall, lap, final, finish, trick,
  start, near.
- Each is sent to the seat it happened to, plus a 4 Hz "hum" engine tone (`:84`).
- The TV also plays the same events. Personal cues are not removed from the TV mix.

**How 6 engines mix:**
- Six identical-timbre saws at 55-190 Hz, each speed-locked to its own kart, so their pitches sit
  close together and beat against each other.
- Each is about 0.41× level, panned to at most 3 positions (3×2 grid). Two karts share each pan
  position.
- With wind and screech on top, the sum is broadband low-mid mud in the 100-400 Hz band that the
  music's bass and kick also occupy. Only the √n scaling stops it from clipping.

**Against the brief's goals:**
- *"Polished and fast like big-studio kart racers":* the biggest gap. The chiptune cues, one-layer
  impacts, identical engines and missing world sound read as prototype audio.
- *"Fun night out, mixed group, one TV":* hurt by clutter. Six players' personal cues all play
  un-panned on the TV, so no one can tell which sound is theirs.
- *"Smooth on a modest laptop":* audio CPU is low today, and every proposal below is sized for it.
- *Avoid "wind-up keys / toy themes":* conflicts with the GO ratchet (`sfx.ts:57`) and the
  MUSIC.md prompts ("wind-up toy ratchet", "tick-tock woodblock").

## 2. Ranked findings

CPU cost is per the whole mix with 6 players: Low = under about 10 extra nodes or one-shot only;
Med = 1 convolver or about 6 to 18 more continuous nodes.

### 1. No real mix architecture: one shared compressor, no limiter, no event ducking (Impact 5 · CPU Low · S)
**Current:** `engine.ts:18-23` (2 buses into 1 compressor). The only duck is the countdown (`music.ts:44`).

**Proposal:**
- Split the buses: `music`, `engines` (continuous kart loops), `world` (impacts, items, hazards),
  `stingers/UI`, `ambience`.
- Put a gentle glue compressor on `engines` and `world` only, so music is no longer pumped by SFX.
- Add a final true limiter: a DynamicsCompressor at thr -2, ratio 20, knee 0, atk 1 ms, followed
  by a tanh WaveShaper soft clip as the ceiling.
- Web Audio has no sidechain input, so emulate it with event ducks via gain automation on bus gains:
  - stinger or final lap: music -6 dB for 1.5 s
  - big hit near a view: engines -4 dB for 300 ms
  - finish fanfare: music -8 dB

Define a fixed level table (music -18, engines -20, world -14, stingers -12 LUFS-ish targets) in one
data file.

### 2. TV plays every player's personal cues, un-panned, with no caps (Impact 5 · CPU saves · S)
**Current:**
- `race-audio.ts:71-74`: `lap`, `finalLap`, `finish`, `trick` and `perfectStart` play centred for
  every player. With 6 players that is 6 final-lap jingles and 6 finish fanfares.
- Pickup, roulette ticks (`:57`), item-ready and tier pings also play for all 6 on the TV, and are
  then repeated on the phone (`phone.ts:67-77`). Network latency makes the two copies flam.
- No cooldown or voice cap anywhere in `sfx.ts`.

**Proposal:**
- Make cues by ownership:
  - The TV keeps race-level moments once: the first final lap, the winner's finish, GO.
  - The TV keeps world sounds: hits, item fire, boosts as heard from outside.
  - Personal cues go phone-only when that seat has phone sound on (roulette, item-ready, tier
    pings, lap, trick, start). They fall back to the TV, panned, when it is off.
- Add a tiny voice manager: a per-name cooldown (for example `whoosh` 120 ms, `rouletteTick`
  playing only for 1 kart at a time on the TV) and a global cap of about 24 one-shots, dropping the
  lowest priority.
- Add ±4% pitch and ±1.5 dB random variation on every one-shot to kill the machine-gun repetition.

### 3. Engines are one generic voice, speed-only, all identical (Impact 5 · CPU Low-Med · M)
**Current:** `voices.ts:6-12`: pitch, cutoff and gain depend only on speed and boost. `VEHICLES` is
used only for `top`. Throttle (gas off), air and offroad change nothing.

**Proposal:** per-vehicle engine profiles in data:
- base pitch spread a third or fifth apart, so the 6 do not beat
- waveform mix
- a "putt" amplitude-modulation LFO at the firing rate (gives the chunky kart thrum, + 1 oscillator)
- arcade gear curve: rpm climbs, then drops about 25% at 3 shift points, so the rising-pitch
  "zoom" reads as speed

Load response:
- Gas on: brighter and louder.
- Gas off: LP closes, plus 1-2 lift-off pops (noise ticks).
- Airborne: rpm flares +15% (wheels unloaded).
- Boost: a separate gritty layer (see #6) rather than just +25% pitch.

Garage turntable: rev the selected kart's engine (reuses the voice).

### 4. Music loop seam, loudness and final-lap pitch warp (Impact 4 · CPU nil · S)
**Current:**
- `music.ts:61`: `loop = true` over the whole decoded MP3, so encoder padding gives a gap or click
  every 60-150 s. MUSIC.md says loop points would be trimmed, but none are set.
- There is no per-track gain, while AI-generated tracks vary by several dB.
- `FINAL_LAP_RATE` 1.06 (`music.ts:7`) shifts the key up a semitone with an audible 1 s tape slide.

**Proposal:**
- A small per-track data table: `{loopStart, loopEnd, gainDb}`. Measure RMS once at decode as a
  fallback normaliser.
- Switch the final-lap rate on a bar line with a short time constant, or drop the rate change in
  favour of #5.

### 5. Final lap and big moments lack dynamic music and stingers (Impact 4 · CPU Low · M)
**Current:**
- The final lap is only a rate change plus `SFX.finalLap` square arpeggios (`sfx.ts:83`).
- The finish is `SFX.finish` (`:87`) on top of the race track while it crossfades to results.
- There are no stingers for position changes, the lead, or the last 10 seconds.

**Proposal**, cheapest first:
- **(a) Filter ladder.** A music LP and high-shelf: slightly closed on laps 1-2, wide open plus
  +1.5 dB on the final lap. This feels like a "layer opens".
- **(b) Code percussion layer.** BPMs are known from MUSIC.md (150, 128, 140, 155). Add a
  bar-synced riser and snare roll into the final lap, plus a code hi-hat or tom layer for the final
  lap.
- **(c) Owner-made intense variant.** Ask the owner for a "final lap" variant of each course track
  and crossfade to it on the downbeat. Owner files are allowed, and this is the AAA-standard option.

Also add:
- duck-and-stinger hits for the final-lap banner and "took the lead"
- a finish sequence: music stop, then a stinger, then results

### 6. Speed states have no sustained sound: boost, slipstream, air (Impact 4 · CPU Low · S)
**Current:**
- Boost is a 0.5 s one-shot (`sfx.ts:76`), though boosts last longer.
- Draft is a single whoosh (`race-audio.ts:76`) with no sustained sound.
- Airtime is silent apart from the boing.

**Proposal:** reuse the existing per-kart wind voice as a state voice:
- Boost: a rumbling, flanged noise "afterburner" for as long as `k.boost > 0`, plus a release tail.
- Draft: a hollow, low-passed tunnel roar with an engine LP-close while `k.draft` is high, then a
  "slingshot" swell on exit.
- Air: wind opens and the engine muffles.

These are what sell "fast" (Pillar 1).

### 7. Gameplay-critical warnings and hazards are silent (Impact 4 · CPU Low · M)
**Current:**
- Orbs, mines and drones make sound only at launch (`sfx.ts:62-64`). There is no in-flight loop
  and no "incoming" warning.
- The 4 moving hazards (jeep, tram, groomer, gear; `race.ts:171-178`) and the lava zone
  (`track.ts:37`) have no sound at all.

**Proposal:**
- In-flight loops: an orb hum and a homing drone buzz. Level each by its distance to the nearest
  kart, panned to that kart's view.
- When a drone or orb locks on, send a game-defined `warn` cue to the target's phone. This adds a
  new entry to `LAYOUT.sounds`, not a package change.
- One loop per course hazard, gated by proximity to any kart: jeep horn and engine, tram bell and
  rail hum, groomer diesel, gear grind and clank. Add a lava bubble and roar bed near the pit.

### 8. Impacts are thin, unscaled, single-layer (Impact 4 · CPU Low · S)
**Current:**
- `hit` (`sfx.ts:70-74`) and `thud` (`:79`) have fixed levels.
- The `wall` event carries no magnitude (`race.ts:120`, `prevSpeed - k.speed` is known but dropped).
- Land is the same regardless of drop height.

**Proposal:**
- Add impact energy to `wall`, `land` and `hit` events.
- Build 3-layer impacts that scale with that energy:
  - a transient click (2 ms noise burst, HP 3 kHz)
  - a body (pitched sine thump plus a band noise)
  - a material tail (metal ring for karts and gears, wood for huts, snow puff on Snowglobe)
- Add a 30 ms engine-bus duck on big hits (#1).

### 9. No surface-dependent tyre layers (Impact 4 · CPU Low · M)
**Current:**
- The screech is one bandpass noise (`sfx.ts:95-112`) for every surface.
- `k.offroad` (`kart.ts:28`) and the zones boost, ice, belt and lava (`kart.ts:111`) have no audio.

**Proposal:**
- Retune the screech per surface:
  - tarmac squeal
  - ice: thin hiss with no squeal
  - snow: soft crunch (AM-gated noise)
- Add one gravel/grass rumble voice per kart, gated by `offroad`. Use LP noise with random
  amplitude grains.
- Add a boost-pad "zap-whomp" on zone entry and a belt clatter loop.
- Add a tyre-skid on hard braking.

### 10. No reverb, ambience or crowd: courses have no place (Impact 3 · CPU Med · M)
**Current:** the graph is completely dry, and no ambience beds exist.

**Proposal:**
- **Reverb:** one shared ConvolverNode on a send, with an IR synthesised at load from decaying
  noise (no downloads). The decay and colour come from course data:
  - Coast: short and open
  - Battery Boulevard: city slap-back
  - Snowglobe: bright glassy dome
  - Gearworks: long metallic hall
- **Ambience:** one synthesised bed per course:
  - surf (slow AM pink noise)
  - city hum and distant traffic
  - wind with glass shimmer
  - lava rumble and gear clank
- **Crowd:** a crowd swell at the start/finish line (formant-filtered noise). Keep it subtle,
  because synthetic crowds turn to hiss if pushed.

Cost: one convolver at about a 1.5 s IR is the largest single CPU item in this list. Test it on the
UHD 770 laptop; its CPU cost is small next to the GPU's.

### 11. Pass-bys use a generic noise whoosh, with no Doppler (Impact 3 · CPU Low · S)
**Current:** `race-audio.ts:45-51` plays the same `whoosh` (`sfx.ts:78`) for passes, item rows
and drafts.

**Proposal:**
- A pass-by one-shot: a brief copy of the passed kart's engine timbre, pitch ×1.12 falling to ×0.9
  over 0.4 s, with a level swell. Pan it across the passer's view, from that view's column edge to
  its centre.
- Keep the air whoosh as a layer.
- A real 3D listener is impossible with 6 shared views, and this event-based Doppler gets the
  effect at one-shot cost.

### 12. Cue palette is chiptune with no UI set, and the GO ratchet contradicts the brief (Impact 3 · CPU nil · S)
**Current:**
- Countdown is a 440 Hz square (`sfx.ts:55`), GO is a square chord plus the wind-up ratchet
  (`:56-57`).
- Lap, final, finish and trick are square or triangle arpeggios (`:82-87`).
- Menus have only move, confirm and back (`:89-91`). There is no hover (Playtest step 2), join,
  ready, cup/podium or error sound.

**Proposal:** a "grown-up" cue set:
- FM or bell-like tones (2-operator FM: sine modulating sine)
- layered with soft noise transients
- a shared key and motif matched to each course's music

Replace the ratchet with a starter-light "thunk" and engine rev. Flag the MUSIC.md ratchet and
woodblock prompts to the owner. Add hover, join chime, ready, podium, error and cup-advance sounds.
Rebalance the phone `LAYOUT.sounds` to the same motif after Playtest 3 step 16 results come in.

## Suggested order
#1 and #2 first: they are S, cut clutter and set up everything else. Then #3, #4 and #6, which
carry the AAA "speed and power" read. Then #7 and #8 (readability), then #5, #9, #10, #11 and #12.
Every item is S or M and keeps audio CPU well under the frame budget. #10 is the only item to
profile on the UHD 770.
