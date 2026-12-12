import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine, mixLevels } from '../src/audio/engine.ts';
import { screechVoice, tone, windVoice } from '../src/audio/sfx.ts';
import { engineVoice } from '../src/audio/voices.ts';

// A stand-in AudioContext: just enough nodes to follow where each sound is connected.
class FakeNode {
  outs: unknown[] = [];
  param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  gain = this.param(); frequency = this.param(); Q = this.param(); pan = this.param(); detune = this.param();
  threshold = this.param(); knee = this.param(); ratio = this.param(); attack = this.param(); release = this.param();
  type = ''; buffer: unknown = null; loop = false;
  connect(n: unknown) { this.outs.push(n); return n; }
  disconnect() {} start() {} stop() {}
}
class FakeContext {
  state = 'running'; currentTime = 0; sampleRate = 8000;
  destination = new FakeNode();
  createGain() { return new FakeNode(); } createOscillator() { return new FakeNode(); } createBiquadFilter() { return new FakeNode(); }
  createStereoPanner() { return new FakeNode(); } createDynamicsCompressor() { return new FakeNode(); } createBufferSource() { return new FakeNode(); }
  createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
}
function unlocked() {
  (globalThis as { AudioContext?: unknown }).AudioContext = FakeContext;
  const a = new AudioEngine();
  a.unlock();
  return a;
}
/** Every node a sound reaches, following connections from its first node. */
function reaches(from: unknown): Set<unknown> {
  const seen = new Set<unknown>(), todo = [from];
  while (todo.length) { const n = todo.pop() as FakeNode; if (seen.has(n)) continue; seen.add(n); todo.push(...(n.outs ?? [])); }
  return seen;
}
/** Whether any of these sources is wired through to the bus (an LFO feeds a parameter, not a bus). */
const feeds = (bus: unknown, nodes: FakeNode[]) => nodes.some((n) => reaches(n).has(bus));

test('mix routing: engines, screech and wind go to the beds bus; one-shot effects to the sfx bus; all through the limiter', () => {
  const a = unlocked();
  const made: FakeNode[] = [];
  const ctx = a.ctx as unknown as FakeContext;
  for (const k of ['createOscillator', 'createBufferSource'] as const) { const f = ctx[k].bind(ctx); ctx[k] = () => { const n = f(); made.push(n); return n; }; }
  for (const voice of [() => engineVoice(a, 0.3), () => screechVoice(a, -0.3), () => windVoice(a, 0)]) {
    made.length = 0;
    voice();
    assert.ok(feeds(a.beds, made) && !feeds(a.sfx, made), 'held voices on the beds bus');
  }
  made.length = 0;
  tone(a, { f: 440, dur: 0.1 });
  assert.ok(feeds(a.sfx, made) && !feeds(a.beds, made), 'one-shots on sfx');
  for (const bus of [a.music, a.sfx, a.beds]) assert.ok(reaches(bus).has(ctx.destination), 'reaches the speakers');
  assert.ok(a.limiter && reaches(a.beds).has(a.limiter), 'through the limiter');
});

test('mix levels: menus leave the beds silent; the final lap lifts the music over the engines', () => {
  const menu = mixLevels('menu', false), race = mixLevels('racing', false), last = mixLevels('racing', true);
  assert.equal(menu.beds, 0);
  assert.ok(race.beds > 0 && race.sfx > 0 && race.music > 0);
  assert.ok(last.music > race.music && last.beds < race.beds, 'final-lap layer');
  assert.ok(last.sfx === race.sfx, 'effects stay put');
});
