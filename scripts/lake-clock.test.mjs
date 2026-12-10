import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

async function load(relative) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

const lake = await load('../src/lib/lakeClock.ts');

// Read from the running Klarer See scene itself (KW.Treal, KW.Date, KW.sun with KW.lat = 44).
const FROM_THE_SCENE = [
  { ms: 1796900000000, hr: 21.974432, el: -41.880638, dark: 1 },
  { ms: 1797000000000, hr: 10.610795, el: 63.31087, dark: 0 },
  { ms: 1797012345678, hr: 22.339176, el: -31.157654, dark: 1 },
  { ms: 1800000000000, hr: 17.428977, el: 5.886323, dark: 0 },
  { ms: 1781000000000, hr: 8.338068, el: 14.247777, dark: 0 },
];

test('the lake clock matches the wallpaper', () => {
  for (const ref of FROM_THE_SCENE) {
    const moment = lake.lakeMoment(ref.ms);
    assert.ok(Math.abs(moment.hour - ref.hr) < 1e-5, `hour at ${ref.ms}: ${moment.hour} vs ${ref.hr}`);
    assert.ok(Math.abs(moment.sunElevation - ref.el) < 1e-5, `sun at ${ref.ms}: ${moment.sunElevation} vs ${ref.el}`);
    assert.equal(moment.dark, ref.dark);
  }
});

test('a lake day lasts 24 real minutes', () => {
  const start = 1797000000000;
  const a = lake.lakeMoment(start);
  const b = lake.lakeMoment(start + 24 * 60 * 1000);
  assert.ok(Math.abs(a.hour - b.hour) < 1e-9);
});

test('dusk fades between day and night', () => {
  // Walk one lake day in real 5-second steps; the fade must pass through the middle.
  const seen = new Set();
  for (let t = 0; t < 24 * 60; t += 5) seen.add(Math.round(lake.lakeMoment(1797000000000 + t * 1000).dark * 4));
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4]);
});

test('lake time reads like a clock', () => {
  assert.equal(lake.formatLakeTime(0), '0:00');
  assert.equal(lake.formatLakeTime(9.5), '9:30');
  assert.equal(lake.formatLakeTime(23.999), '23:59');
});
