// Speed blur and lines only on boost (v2.1 A5): cruising stays crisp, and a bigger boost shows more.
import assert from 'node:assert/strict';
import test from 'node:test';
import { speedAmount } from '../src/render/speed.ts';
import { THEMES } from '../src/render/world/theme.ts';

test('no speed effect without a boost, even at top speed', () => {
  assert.equal(speedAmount(0), 0);
  assert.equal(speedAmount(-1), 0);
});

test('a boost shows at least half, a big boost (2 s or more left) shows it all', () => {
  assert.ok(Math.abs(speedAmount(0.01) - 0.5) < 0.01);
  assert.equal(speedAmount(2), 1);
  assert.equal(speedAmount(5), 1);
});

test('rises with the boost left and stays in 0..1', () => {
  let last = -1;
  for (let b = 0.01; b <= 3; b += 0.05) {
    const a = speedAmount(b);
    assert.ok(a >= last && a >= 0 && a <= 1);
    last = a;
  }
});

test('every course has its own grade, and the light is not mostly fill', () => {
  for (const t of Object.values(THEMES)) {
    assert.ok(t.grade.sat > 0.8 && t.grade.sat < 1.4, t.id);
    assert.ok(t.grade.bloom >= 0 && t.grade.bloom <= 1.5, t.id);
    assert.ok(t.light.hemi <= 1 && t.light.sunI >= 1.4 * t.light.hemi, `${t.id}: sun ${t.light.sunI} vs fill ${t.light.hemi}`);
  }
  assert.ok(THEMES.snowglobe.grade.bloom < THEMES.battery.grade.bloom, 'snow blooms less than the night');
});

test('every vehicle has wheel contact points for its shadow (Hover pads too; a Moto has two, on the centreline)', async () => {
  const { wheelContacts } = await import('../src/render/models/kart.ts');
  const { VEHICLES } = await import('../src/sim/vehicles.ts');
  for (const id of Object.keys(VEHICLES) as (keyof typeof VEHICLES)[]) {
    const c = wheelContacts(id);
    assert.ok(c.length === 4 || (id === 'moto' && c.length === 2), `${id}: ${c.length}`);
    assert.ok(c.some(([, z]) => z > 0) && c.some(([, z]) => z < 0), id);
  }
});
