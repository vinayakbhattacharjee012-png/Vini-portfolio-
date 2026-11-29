import assert from 'node:assert/strict';
import { test } from 'node:test';
import { H } from '../src/modules/extra/index.js';
import { TOOLS } from '../src/modules/extra/tools.js';
import { catalog } from '../src/registry/defs.js';

const f = (root: string, name: string, x = '') => TOOLS[root][name].fn(x);
const run = (k: string, input?: string) => (H[k] as any)({ a: { input } });

test('210 new features are indexed, each with a real handler', async () => {
  const bases = catalog.bases.filter((b) => b.module === 'extra');
  assert.equal(bases.length, 210);
  for (const b of bases) assert.equal(typeof H[`${b.root}.${b.name}`], 'function', b.handlerKey);
});
test('text and codec round-trips', () => {
  assert.equal(f('text', 'reverse', 'abc'), 'cba');
  assert.equal(f('text', 'morse', 'SOS'), '... --- ...');
  assert.equal(f('codec', 'unmorse', f('text', 'morse', 'SOS')), 'SOS');
  assert.equal(f('codec', 'unhex', f('text', 'hex', 'hi')), 'hi');
  assert.equal(f('codec', 'base64dec', f('text', 'base64enc', 'hello')), 'hello');
  assert.equal(f('codec', 'roman', '1994'), 'MCMXCIV'); assert.equal(f('codec', 'unroman', 'MCMXCIV'), '1994');
  assert.equal(f('codec', 'uncaesar', f('codec', 'caesar', 'abc')), 'abc');
  assert.equal(f('codec', 'bin2dec', '1010'), '10'); assert.equal(f('codec', 'dec2hex', '255'), 'ff');
  assert.throws(() => f('codec', 'unhex', 'zz'), /Not valid hex/);
  assert.equal(f('codec', 'sha256', ''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(f('codec', 'fnv1a', 'a'), 'e40c292c');
});
test('math and analysis are exact', () => {
  assert.equal(f('math', 'primes', '5'), '2, 3, 5, 7, 11');
  assert.equal(f('math', 'fib', '10'), '55');
  assert.equal(f('math', 'median', '3 1 2 10'), '2.5');
  assert.equal(f('math', 'gcd', '12 18'), '6'); assert.equal(f('math', 'lcm', '4 6'), '12');
  assert.throws(() => f('math', 'div', '1 0'), /zero/);
  assert.equal(f('analyze', 'levenshtein', 'kitten|sitting'), '3');
  assert.equal(f('analyze', 'hamming', 'karolin|kathrin'), '3');
  assert.equal(f('analyze', 'anagram', 'listen|silent'), '✅ Anagrams');
  assert.equal(f('analyze', 'longestrun', 'aaabbbbc'), '4');
});
test('conversions and dates', () => {
  assert.equal(f('convert', 'c2f', '100'), '212 °F');
  assert.equal(f('convert', 'sec2hms', '3661'), '1:01:01'); assert.equal(f('convert', 'hms2sec', '1:01:01'), '3661');
  assert.equal(f('convert', 'bytes', '1536'), '1.5 KiB');
  assert.equal(f('time', 'leapyear', '2024'), 'Yes'); assert.equal(f('time', 'leapyear', '1900'), 'No');
  assert.equal(f('time', 'daysinmonth', '2024 2'), '29');
  assert.equal(f('time', 'weekday', '2026-01-01'), 'Thursday');
  assert.equal(f('time', 'weekofyear', '2026-01-01'), '1');
  assert.equal(f('time', 'quarter', '2026-08-15'), 'Q3');
  assert.equal(f('time', 'eom', '2024-02-10'), '2024-02-29');
  assert.equal(f('time', 'adddays', '2026-01-30|2'), '2026-02-01');
  assert.equal(f('time', 'duration', '90061'), '1d 1h 1m 1s');
});
test('colour maths', () => {
  assert.equal(f('color', 'contrast', '#000|#fff'), '21.00:1');
  assert.equal(f('color', 'hexrgb', '#fff'), 'rgb(255, 255, 255)');
  assert.equal(f('color', 'invert', '#000000'), '#ffffff');
  assert.equal(f('color', 'isdark', '#101010'), '🌑 Dark');
});
test('stable tools are deterministic; random tools stay in range', () => {
  assert.equal(f('fun', 'rate10', 'pizza'), f('fun', 'rate10', 'Pizza'));
  const n = Number(f('gen', 'randint', '1 6')); assert.ok(n >= 1 && n <= 6);
  assert.match(f('gen', 'uuid'), /^[0-9a-f-]{36}$/); assert.equal(f('gen', 'password', '20').length, 20);
  assert.match(f('gen', 'snowflake'), /^\d{17,20}$/);
});
test('handlers return content, friendly errors, and a fallback for empty output', async () => {
  assert.deepEqual((await run('text.upper', 'hi')).content, 'HI');
  assert.equal(await run('math.div', '1 0'), '⚠️ Cannot divide by zero.');
  assert.equal((await run('text.uniqwords', '')).content, '—');
  assert.match((await run('gen.bool')).content, /^(true|false)$/);
});
