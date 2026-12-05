import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLayout } from 'remote-core';
import { LAYOUT, cueFor, makePhoneAudio } from '../src/phone.ts';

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
  const evs = [{ t: 'pickup', seat: 1 }, { t: 'fire', seat: 1, kind: 'orb' }, { t: 'hit', seat: 1, by: 2 }, { t: 'zap', seat: 1, by: 2, kind: 'emp' },
    { t: 'boost', seat: 1, tier: 2 }, { t: 'wall', seat: 1 }, { t: 'lap', seat: 1, lap: 1 }, { t: 'lap', seat: 1, lap: 2 }, { t: 'finish', seat: 1, place: 1 }] as const;
  for (const e of evs) { const c = cueFor(e as any, 3); assert.ok(c && names.has(c.name), e.t); }
  assert.equal(cueFor({ t: 'lap', seat: 1, lap: 2 }, 3)!.name, 'final');
  assert.equal(cueFor({ t: 'boost', seat: 1, tier: 0 }, 3), null);
});

test('phone sound goes only to that player, and not at all when they turned it off', () => {
  const sent: string[] = [];
  const pa = makePhoneAudio({ sfx: (s, n) => sent.push(`${s}:${n}`), hum: () => {} }, (slot) => slot !== 2);
  const k = { driftDir: 0, driftCharge: 0, speed: 0 };
  const race = { laps: 3, racers: [1, 2, 101].map((seat) => ({ seat, vehicle: 'buggy', k, finish: null })) } as any;
  pa.update(race, [{ t: 'hit', seat: 1, by: 2 }, { t: 'hit', seat: 2, by: 1 }, { t: 'hit', seat: 101, by: 1 }], 0);
  assert.deepEqual(sent, ['1:hit']);
});

test('drift sparks ping each time the colour steps up, once', () => {
  const sent: string[] = [];
  const pa = makePhoneAudio({ sfx: (s, n) => sent.push(n), hum: () => {} }, () => true);
  const k = { driftDir: 1, driftCharge: 0, speed: 20 };
  const race = { laps: 3, racers: [{ seat: 1, vehicle: 'buggy', k, finish: null }] } as any;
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
