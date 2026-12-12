import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatColor } from '../src/screens.ts';

const PALETTE = ['#e63946', '#2a9df4', '#2bb673', '#f4b400', '#9b5de5', '#ff5fa2'];

test('phones and CPU seats never share a colour in a lobby of up to six', () => {
  for (let phones = 0; phones <= 6; phones++) {
    const slots = [...Array.from({ length: phones }, (_, i) => 1 + i), ...Array.from({ length: 6 - phones }, (_, i) => 201 + i)];
    const colors = slots.map((s) => seatColor(s, PALETTE));
    assert.equal(new Set(colors).size, 6, `${phones} phones: ${colors.join(' ')}`);
  }
});
