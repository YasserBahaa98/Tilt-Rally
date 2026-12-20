import assert from 'node:assert/strict';
import test from 'node:test';
import { autopilot } from '../src/sim/input.ts';
import { spawnKart, stepKart } from '../src/sim/kart.ts';
import { buildTrack } from '../src/sim/track.ts';
import { VEHICLES, type VehicleId } from '../src/sim/vehicles.ts';
import { COURSES } from '../src/tracks/index.ts';

for (const c of COURSES.filter((x) => x.def?.finish === undefined)) { // laps courses (a sprint has its own test)
  test(`${c.name}: a 0.8–1.3 km loop that never comes close to itself`, () => {
    const t = buildTrack(c.def!), s = t.samples, n = s.length;
    assert.ok(t.length > 750 && t.length < 1300, `length ${t.length}`);
    for (let i = 0; i < n; i += 3) for (let j = i + 60; j < n - Math.max(0, 60 - i); j += 3)
      assert.ok(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z) > 2 * t.wall + 8, `samples ${i} and ${j} too close`);
  });

  test(`${c.name}: every vehicle laps it on autopilot with no respawns`, () => {
    const t = buildTrack(c.def!);
    for (const id of Object.keys(VEHICLES) as VehicleId[]) {
      const k = spawnKart(t, 0, 0);
      let prev = k.s, dist = 0, i = 0;
      for (; i < 60 * 90 && dist < t.length; i++) {
        stepKart(k, autopilot(k, t, VEHICLES[id]), VEHICLES[id], t);
        let d = k.s - prev;
        if (d < -t.length / 2) d += t.length;
        assert.ok(d > -5, `${id} went back ${d.toFixed(1)} m at s=${prev.toFixed(0)}`);
        dist += Math.max(0, d); prev = k.s;
      }
      assert.ok(dist >= t.length, `${id} didn't finish a lap`);
    }
  });
}
