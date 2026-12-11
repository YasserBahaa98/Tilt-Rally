import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLayout } from 'remote-core';
import { HUM, LAYOUT, cueFor, makePhoneAudio, phoneHum } from '../src/phone.ts';

test('the Tilt Rally layout passes the phone-side checks unchanged', () => {
  assert.deepEqual(parseLayout(LAYOUT), LAYOUT);
});

test('layout: Brake sits right under Gas, Item right above Drift, nothing overlaps', () => {
  const by = (n: string) => LAYOUT.buttons.find((b) => b.b === n)!;
  const gas = by('gas'), brake = by('brake'), item = by('item'), drift = by('drift');
  assert.equal(brake.x, gas.x);
  assert.ok(brake.y >= gas.y + gas.h && brake.y - (gas.y + gas.h) < 8);
  assert.equal(item.x, drift.x);
  assert.ok(drift.y >= item.y + item.h);
  const bs = LAYOUT.buttons;
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i], b = bs[j];
    assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.b} overlaps ${b.b}`);
  }
});

test('every cue a race can send is one of the layout sounds', () => {
  const names = new Set(Object.keys(LAYOUT.sounds!));
  for (const n of ['go', 'spark1', 'spark2', 'spark3']) assert.ok(names.has(n), n);
  const evs = [{ t: 'pickup', seat: 1 }, { t: 'fire', seat: 1, kind: 'orb' }, { t: 'hit', seat: 1, by: 2 }, { t: 'zap', seat: 1, by: 2, kind: 'surge' },
    { t: 'boost', seat: 1, tier: 2 }, { t: 'wall', seat: 1 }, { t: 'lap', seat: 1, lap: 1 }, { t: 'lap', seat: 1, lap: 2 }, { t: 'finish', seat: 1, place: 1 }] as const;
  for (const e of evs) { const c = cueFor(e as any, 3); assert.ok(c && names.has(c.name), e.t); }
  assert.equal(cueFor({ t: 'lap', seat: 1, lap: 2 }, 3)!.name, 'final');
  assert.equal(cueFor({ t: 'boost', seat: 1, tier: 0 }, 3), null);
});

test('phone sound goes only to that player, and not at all when they turned it off', () => {
  const sent: string[] = [];
  const pa = makePhoneAudio({ sfx: (s, n) => sent.push(`${s}:${n}`), hum: () => {} }, (slot) => slot !== 2);
  const k = { driftDir: 0, driftCharge: 0, speed: 0 };
  const race = { laps: 3, shots: [], racers: [1, 2, 101].map((seat) => ({ seat, vehicle: 'buggy', k, finish: null })) } as any;
  pa.update(race, [{ t: 'hit', seat: 1, by: 2 }, { t: 'hit', seat: 2, by: 1 }, { t: 'hit', seat: 101, by: 1 }], 0);
  assert.deepEqual(sent, ['1:hit', '1:confirm', '1:confirm']); // seat 1 also hit 2 and 101: it hears both land
});

test('drift sparks ping each time the colour steps up, once', () => {
  const sent: string[] = [];
  const pa = makePhoneAudio({ sfx: (s, n) => sent.push(n), hum: () => {} }, () => true);
  const k = { driftDir: 1, driftCharge: 0, speed: 20 };
  const race = { laps: 3, shots: [], racers: [{ seat: 1, vehicle: 'buggy', k, finish: null }] } as any;
  for (let c = 0; c < 3; c += 0.05) { k.driftCharge = c; pa.update(race, [], 0); }
  assert.deepEqual(sent, ['spark1', 'spark2', 'spark3']);
});

test('the new thrills ring on your phone: trick, perfect start, near miss (each one a sound the layout defines)', async () => {
  const { cueFor, LAYOUT } = await import('../src/phone.ts');
  for (const t of ['trick', 'start', 'near'] as const) {
    const c = cueFor({ t, seat: 3 }, 3);
    assert.deepEqual(c, { seat: 3, name: t });
    assert.ok(LAYOUT.sounds![t], t);
  }
  assert.ok(Object.keys(LAYOUT.sounds!).length <= 24, 'Wii-Phone accepts at most 24 sounds');
});

// v2.1 PR 5: phone-first audio.
test('every phone sound fits a phone speaker: 300 Hz-5 kHz, never louder than 0.8 at any moment, 24 sounds at most', () => {
  const sounds = Object.entries(LAYOUT.sounds!);
  assert.ok(sounds.length <= 24);
  for (const [name, parts] of sounds) {
    for (const p of parts) for (const f of [p.f0, p.f1]) assert.ok(f >= 300 && f <= 5000, `${name}: ${f} Hz`);
    const peak = Math.max(...parts.map((p) => parts.filter((q) => (q.delay ?? 0) <= (p.delay ?? 0) && (p.delay ?? 0) < (q.delay ?? 0) + q.ms).reduce((s, q) => s + q.gain, 0)));
    assert.ok(peak <= 0.8 + 1e-9, `${name}: peak ${peak}`);
  }
});

// Owner, 2026-12-11: a little of the car engine on the phones (spec finale-awards-phone-engine-2026-12-11.md).
test('each phone hums its own engine, quietly, at most 5 times a second, and goes silent when that player finishes', () => {
  const hums: [number, number, number][] = [];
  const pa = makePhoneAudio({ sfx: () => {}, hum: (s, f, g) => hums.push([s, f, g]) }, () => true);
  const k = { driftDir: 0, driftCharge: 0, speed: 5, boost: 0, air: false, draft: 0 };
  const r = { seat: 1, vehicle: 'buggy', place: 1, item: null, itemIn: 0, k, finish: null as number | null };
  const race = { laps: 3, tick: 9999, phase: 'racing', shots: [], racers: [r] } as any;
  for (let t = 0; t < 1000; t += 16) { k.speed += 0.5; pa.update(race, [], t); }
  assert.ok(hums.length >= 4 && hums.length <= 5, `sent ${hums.length} in 1 s`);
  assert.ok(hums.every(([s, , g]) => s === 1 && g > 0 && g <= HUM.boostGain));
  assert.ok(hums.at(-1)![1] > hums[0][1], 'pitch rises with speed');
  r.finish = 100; pa.update(race, [], 1001);
  assert.deepEqual(hums.at(-1), [1, 0, 0]);
  const n = hums.length; pa.update(race, [], 1500); assert.equal(hums.length, n, 'stays silent');
  pa.stop();
  assert.ok(hums.slice(n).every(([, , g]) => g === 0));
});

test('phone hum: louder and higher with speed, a lift when boosting, inside the package limits', () => {
  const idle = phoneHum(0, false), top = phoneHum(1, false), boost = phoneHum(1, true);
  assert.ok(idle.g < top.g && top.g < boost.g && boost.g <= 0.5);
  assert.ok(idle.f < top.f && top.f < boost.f && boost.f <= 2000);
});

test('the attacker hears a hit land (or a shield take it); a Surge zap, shield breaks and slipstreams have their own sounds', () => {
  const sent: string[] = [];
  const pa = makePhoneAudio({ sfx: (s, n) => sent.push(`${s}:${n}`), hum: () => {} }, () => true);
  const k = { driftDir: 0, driftCharge: 0, speed: 0, boost: 0, air: false, draft: 0 };
  const race = { laps: 3, shots: [], racers: [1, 2].map((seat) => ({ seat, vehicle: 'buggy', place: seat, item: null, itemIn: 0, k, finish: null })) } as any;
  pa.update(race, [{ t: 'hit', seat: 1, by: 2 }, { t: 'block', seat: 2, by: 1 }, { t: 'zap', seat: 1, by: 2, kind: 'surge' }, { t: 'draft', seat: 2 }, { t: 'hit', seat: 1, by: -1 }], 0);
  assert.deepEqual(sent, ['1:hit', '2:confirm', '2:block', '1:confirm', '1:zap', '2:draft', '1:hit']);
  for (const n of new Set(sent.map((s) => s.split(':')[1]))) assert.ok(LAYOUT.sounds![n], n);
});

test('a homing drone locking on warns its target once; an item landing and an overtake ring too', () => {
  const sent: string[] = [];
  const pa = makePhoneAudio({ sfx: (s, n) => sent.push(`${s}:${n}`), hum: () => {} }, () => true);
  const k = { driftDir: 0, driftCharge: 0, speed: 0, boost: 0, air: false, draft: 0 };
  const me = { seat: 1, vehicle: 'buggy', place: 2, item: { kind: 'orb', uses: 1 }, itemIn: 5, k, finish: null };
  const race = { laps: 3, shots: [], racers: [me] } as any;
  pa.update(race, [], 0);
  race.shots = [{ kind: 'drone', target: 0 }]; me.itemIn = 0; me.place = 1;
  pa.update(race, [], 10); pa.update(race, [], 20);
  assert.deepEqual(sent.sort(), ['1:pass', '1:ready', '1:warn']);
  for (const n of ['pass', 'ready', 'warn']) assert.ok(LAYOUT.sounds![n], n);
});

test('the TV skips a seat\'s personal cues only while that seat\'s phone plays them', async () => {
  const { tvSkips } = await import('../src/audio/race-audio.ts');
  const owns = (seat: number) => seat === 1;
  for (const e of [{ t: 'pickup', seat: 1 }, { t: 'lap', seat: 1, lap: 1 }, { t: 'trick', seat: 1 }, { t: 'start', seat: 1 }, { t: 'near', seat: 1 }, { t: 'boost', seat: 1, tier: 2 }] as const)
    assert.equal(tvSkips(e as any, owns), true, e.t);
  assert.equal(tvSkips({ t: 'pickup', seat: 2 } as any, owns), false, 'no phone: the TV covers it');
  for (const e of [{ t: 'go' }, { t: 'hit', seat: 1, by: 2 }, { t: 'fire', seat: 1, kind: 'orb' }, { t: 'finish', seat: 1, place: 1 }] as const)
    assert.equal(tvSkips(e as any, owns), false, `${e.t} stays on the TV`);
});

test('a phone that drops and comes back gets no stale chimes (an overtake or item from while it was away)', () => {
  const sent: string[] = [];
  let on = true;
  const pa = makePhoneAudio({ sfx: (s, n) => sent.push(n), hum: () => {} }, () => on);
  const k = { driftDir: 0, driftCharge: 0, speed: 0, boost: 0, air: false, draft: 0 };
  const me = { seat: 1, vehicle: 'buggy', place: 3, item: { kind: 'orb', uses: 1 }, itemIn: 9, k, finish: null };
  const race = { laps: 3, shots: [], racers: [me] } as any;
  pa.update(race, [], 0);
  on = false; pa.update(race, [], 2000);
  me.place = 1; me.itemIn = 0;
  on = true; pa.update(race, [], 4000);
  assert.deepEqual(sent, []);
});
