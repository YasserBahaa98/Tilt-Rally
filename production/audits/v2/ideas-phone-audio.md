# v2 Ideas: Phone-First Audio (follow-up to audio.md)

The owner usually plays with audio coming from the phones. This doc redesigns the audio plan
around that. Design only: nothing in `src/` was changed, and the Wii-Phone package was read but
not touched. Every change in section 2 works within what the package does today.

## 1. What a phone can play today (read from the package source)

**Sound definitions** (`remote-core/src/protocol.ts:14-16, 96-118`):
- The game sends `Layout.sounds` once, inside the `layout` message, when a phone joins.
  The layout message has to fit in 16 KB (`MAX_MSG`).
- **At most 24 named sounds.** Names match `^[a-z0-9-]{1,16}$`. Tilt uses 14, so **10 slots are free**.
- Each sound has 1 to 4 `Synth` parts: `{wave: sine|square|sawtooth|triangle|noise, f0, f1 (20-8000 Hz), ms (10-2000), gain (0-1), delay?}`.
- How a part plays (`remote-controller/src/sound.ts:24-58`):
  - The pitch makes an exponential sweep from f0 to f1.
  - The envelope is fixed: a 5 ms attack, then an exponential decay to silence at `ms`. There is
    no sustain or release control.
  - Noise goes through a band-pass with Q fixed at 1.5, and the band sweeps f0 to f1.
  - Every part connects straight to `destination`. There is no master gain, compressor or limiter.
- **A call is just `sfx(slot, name)`.** It cannot set pitch, level or pan. The only way to get
  variation is to define more named sounds.

**The hum** (`sound.ts:60-76`, `host.ts:185-188`):
- One voice per phone: a sawtooth through a low-pass fixed at 900 Hz.
- `hum(slot, f, g)`: f is clamped to 0-2000 Hz, g to 0-0.5. Both glide with a time constant of 80 ms.
- The game can't change the timbre, the filter or a second oscillator.
- The package doc says to "call at a few Hz at most". Tilt sends 4 Hz (`phone.ts:58`).

**Transport, rate and latency** (`host.ts:89-92`, `pad.ts:135`):
- `sfx` and `hum` go over the WebRTC data channel when it is open, otherwise over the WebSocket relay.
- The data channel is `ordered:false, maxRetransmits:0`, so a lost packet is a lost cue. It is not
  resent and nobody is told.
- The relay is reliable but slower, and every message passes through the Worker. The Worker has
  no per-message rate limit (only a connection cap, `worker/src/index.ts:35`), but the free daily
  limit covers that traffic.
- Today's load is 6 phones × 4 hum messages a second = 24 msg/s, plus bursts of cues.
- `sfx` is dropped when that phone is not connected (`host.ts:179`).
- Latency (estimates, not measured): about rtt/2 one way, plus the phone's own output latency
  (about 10-30 ms on iOS, often 40-150 ms on Android).
  - A phone cue therefore lands roughly 30-200 ms after the TV picture.
  - Fine for personal confirmations. Too loose for a shared countdown on a slow path.
- The game can see each player's `path` (direct/turn/relay) and measured `rtt` (`host.ts:6, 22`).

**Unlock, mute and volume:**
- The AudioContext is created or resumed only by a tap: Start, or any pad press (`main.ts:47, 112`).
- `play()` does nothing until the context is running, so cues sent before the first tap are lost.
- **iOS silent switch:** Safari plays Web Audio on the ringer channel by default, so the silent
  switch mutes everything. The package does not set `navigator.audioSession`.
- Volume is the phone's media volume. The game's only lever is the recipe gains, and the hum is
  capped at 0.5.
- **The game cannot tell that a phone is silent.** The phone never reports its audio state. The
  only signal is the per-seat "phone sound" toggle in Settings (`main.ts:49, 237`).
- Lock screen or app switch: the phone disconnects, then reconnects to the same slot when it is
  visible again (`main.ts:174`). Cues sent while it is away are dropped.

**Phone speakers themselves:**
- Phone speakers roll off below about 300-500 Hz, and the parts sum with no limiter. Today that causes three problems:
  - The hum at 55-165 Hz (`phone.ts:84`) is heard only through its harmonics. At gain 0.035-0.055
    it is close to inaudible when the phone is the main speaker.
  - The body of `hit` (square 220→60 Hz) and all of `wall` (noise 400→120 Hz) are mostly below
    what a phone speaker can reproduce.
  - `hit` peaks at 0.7+0.3 = 1.0 with nothing to stop it clipping, and `spark3` stacks overlapping parts.

## 2. Phone-first design

**The principle: your phone is your car, and the TV is the race.**

Each player's phone plays everything that is only about them:
- their engine
- their item roulette and "item ready"
- their drift sparks, boosts and hits
- their lap, final lap and finish
- a lock-on warning

Because each phone sits in its owner's hands, this solves audio.md finding #2 ("no one can tell
which sound is theirs") for free. The sound comes from a real place in the room.

**The TV keeps what everyone shares:**
- music (phones can't play files, and 4 short synth parts can't carry it)
- the countdown and GO
- the first final-lap moment and the winner's finish
- world sounds: item fire, hits as heard from outside, hazards
- a lowered pack of engines, so the race still sounds busy

Nothing plays on both the TV and a phone. A sound on both arrives at two different times, which
smears it, and it doubles the clutter.

**If the TV audio is off,** each phone still gets the countdown (`count`/`go`), its own final lap
and its own finish, so the race stays playable. Only music and world sounds are lost.

**When a phone can't be heard, the TV covers that seat:**
- **Sound toggled off in Settings, or the phone disconnected** (`players[slot].connected`): that
  seat's personal cues fall back to the TV, panned to its view. The rule is: the TV plays the cue
  if the phone can't.
- **Silent switch or volume at zero:** the game can't detect this. A sound check at join (change
  7) makes the player notice. If they still want it off, they switch it off in Settings, and the
  rule above takes over.
- **Slow path** (relay, or rtt over 150 ms): cues where timing matters (`count`, `go`, `start`)
  stay on the TV for that seat. Everything else still goes to the phone.

### Ranked changes (max 12)
Effort: S = under half a day, M = 1-2 days. Impact is 1-5. "Risk" covers message rate and latency.

| # | Change | File(s) | Effort | Impact | Risk |
|---|---|---|---|---|---|
| 1 | **Each cue has one owner.** When a seat's phone is on and connected, the TV skips that seat's personal cues (pickup, roulette, item-ready, tier ping, lap, trick, start, near, boost one-shot). Otherwise they play on the TV, panned. | `src/audio/race-audio.ts`, `src/main.ts` (pass `on(seat)`) | S | 5 | None. The phone already gets these. |
| 2 | **Retune the hum for phone speakers.** f 110-330 Hz (an octave up), g 0.10-0.20, a per-vehicle base pitch (from `VEHICLES`), boost ×1.25 and +0.04, airborne +15%, gas off -10% and -0.03. Skip a send if Δf < 2 Hz and Δg < 0.005. | `src/phone.ts:79-85` | S | 5 | Lower than today: the 4 Hz cap stays, and unchanged values aren't re-sent. |
| 3 | **Re-voice the 14 sounds for small speakers.** Content at 300 Hz-5 kHz. `hit`/`wall` bodies move up an octave or more, with a noise click on top. Peak gain sum ≤ 0.8. Change chiptune squares to sine/triangle pairs about 7 cents apart (a bell-ish sound, audio.md #12). | `src/phone.ts:20-36` | S | 4 | None |
| 4 | **Fill the 10 free slots:** `count` (3-2-1), `roulette` (4 staggered ticks in one sound, sent once rather than every 4 ticks), `ready`, `warn`, `zap` (separate from hit), `land`, `draft`, `pass`, `lead`, `win`. That makes 24 of 24. | `src/phone.ts` (`LAYOUT`, `cueFor`, `makePhoneAudio`) | S-M | 4 | Adds about 1-3 msg/s per phone at peaks. The tick roll stays 1 message. |
| 5 | **Lock-on warning:** a `warn` cue to the target's phone when a drone or orb locks on. Needs a sim event. | `src/sim/race.ts` (new event), `src/phone.ts` | M | 4 | A lost packet loses the warning. Mitigation: send it again at most once, 300 ms later, if the lock still holds. |
| 6 | **Sound check at join:** play `pickup` when a phone joins or taps Ready. The lobby card says "Hear a chime? Check the silent switch and volume." (ux-designer owns the wording.) | `src/main.ts`, lobby UI | S | 4 | 1 message per join |
| 7 | **Routing that knows about latency:** read `remote.players[slot].path/rtt`. For relay or rtt > 150 ms, that seat's `count`/`go`/`start` play on the TV. | `src/phone.ts` (`phone()` check), `src/main.ts` | S | 3 | Fewer messages go over the relay |
| 8 | **The TV mix in phone mode:** with at least 1 phone on, the TV engines bus drops 8 dB, so the TV is "the pack" and the phone is "you". Music and world stay as they are. Needs the audio.md #1 buses, or a single gain multiplier until those exist. | `src/audio/engine.ts`, `race-audio.ts` | S | 3 | None |
| 9 | **The phone carries sustained states through the hum:** the hum's pitch and gain rise for as long as `k.boost > 0` and while drafting. This is the phone-side version of audio.md #6. | `src/phone.ts` | S | 3 | None. It uses the same 4 Hz stream. |
| 10 | **Silence the hum where it should stop:** at finish (already done), during the countdown (idle at a low level), and when a seat's toggle goes off (already done at `main.ts:239`). Also re-send the current hum when a phone reconnects. | `src/phone.ts`, `src/main.ts` | S | 2 | 1 message per reconnect |

Left out on purpose:
- Pitch or level variation on cues. There are no slots left, so each variant would cost a named sound.
- Music on phones. The package can't do it.
- Per-phone surface or tyre sounds. The hum's 4 Hz updates and fixed timbre can't carry texture.

### Would need a package change (listed only, no plan to do it)
- `navigator.audioSession.type = 'playback'` on iOS, so the silent switch stops muting the game.
- The phone reporting "audio running / muted" to the host, so the TV fallback could be automatic.
- Pitch and gain parameters on `sfx` (variation without using up slots), and more than 24 sounds or 4 parts.
- A master limiter or compressor on the phone's output.
- Control over the hum's filter cutoff, a second oscillator, or noise. This would give real
  engine character, boost grit and offroad rumble.
- Haptics through `navigator.vibrate`, for hits and walls on Android.
- A reliable or ordered channel option for critical cues such as `go`, `final` and `finish`.

## 3. How this changes the 12 findings in audio.md

| Finding | Before | Now | Why |
|---|---|---|---|
| #2 Ownership, caps | 2 | **1** | It becomes the core of the phone-first plan (change 1) |
| #12 Cue palette | 12 | **3** | The phone cues are now the main cues the player hears (changes 3 and 4) |
| #7 Warnings | 7 | **4** | The target's phone is the best place for a warning (change 5) |
| #6 Sustained speed states | 6 | **5** | The phone half is cheap through the hum (change 9). The TV half stays. |
| #1 Mix architecture | 1 | **2** | Still needed: phone mode needs a TV engines bus (change 8). The TV mix is lighter now. |
| #4 Music loop and loudness | 4 | 6 | Unchanged work. Music is TV-only and now the TV's main job. |
| #5 Final lap music and stingers | 5 | 7 | The TV's shared moments matter more, but phones already give each player a personal final-lap cue |
| #3 Engine profiles (TV) | 3 | **8** | Your own engine is now the phone hum (change 2). The TV engines become a quieter pack. |
| #8 Layered impacts | 8 | 9 | The TV world hits remain. The phone `hit`/`wall` re-voicing is covered by change 3. |
| #11 Pass-by Doppler | 11 | 10 | The passer gets a `pass` cue on their phone. The TV Doppler matters less. |
| #9 Surface tyre layers | 9 | 11 | TV only, and the TV engines are quieter |
| #10 Reverb, ambience, crowd | 10 | 12 | Ambience on the TV is masked by 6 phones in the room. It has the most CPU cost for the least payoff. |

**New order:** change 1, change 2 and change 3 first (all S, all in `phone.ts` and
`race-audio.ts`). Then changes 4, 6 and 7. Then audio.md #1 together with change 8. Then change 5
and audio.md #6/#9. After that, the TV-side items in the order above.
