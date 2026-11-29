import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVELS, resolveLevel } from '../src/modules/verification/challenge.js';
import { auditV2 } from '../src/ui/componentsV2.js';
import { catalog } from '../src/registry/defs.js';

test('three verification levels map to distinct setups; explicit options win', () => {
  assert.deepEqual(Object.keys(LEVELS), ['1', '2', '3']);
  assert.deepEqual(resolveLevel(undefined, {}), { level: 1, mode: 'button', difficulty: 'easy', failure: 'silent', minAgeDays: 0 });
  assert.deepEqual(resolveLevel(2, {}), { level: 2, mode: 'hybrid', difficulty: 'medium', failure: 'cooldown', minAgeDays: 7 });
  assert.deepEqual(resolveLevel('3', {}), { level: 3, mode: 'captcha', difficulty: 'hard', failure: 'quarantine', minAgeDays: 0 });
  assert.equal(resolveLevel(3, { failure: 'kick', minAge: 30 })!.failure, 'kick'); assert.equal(resolveLevel(3, { minAge: 30 })!.minAgeDays, 30);
  assert.equal(resolveLevel(4, {}), undefined); assert.equal(resolveLevel(0, {}), undefined);
});
test('verify setup takes a level and is reachable by prefix order (role first, level second)', () => {
  const b = catalog.base('verify', 'setup')!;
  assert.deepEqual(b.opts.slice(0, 2).map((o) => o.n), ['role', 'level']); assert.equal(b.opts.find((o) => o.n === 'mode')!.req, false);
  void auditV2;
});
