import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindArgs, resolveBase, tokenize, usage } from '../src/modules/prefix/index.js';

const guild: any = {
  client: { users: { fetch: async (id: string) => { if (id !== '123456789012345678') throw new Error('nope'); return { id }; } } },
  roles: { cache: new Map() }, channels: { cache: new Map() },
};

test('tokenize keeps quoted text together', () => {
  assert.deepEqual(tokenize('mod ban "bad guy" 2'), ['mod', 'ban', 'bad guy', '2']);
});
test('resolveBase finds grouped, single-feature and unknown commands', () => {
  assert.equal(resolveBase(['mod', 'kick'])?.base.handlerKey, 'moderation.mod.kick');
  assert.equal(resolveBase(['kick', 'kick'])?.base.root, 'kick');
  assert.equal(resolveBase(['nope']), undefined);
});
test('bindArgs maps mentions, numbers and trailing text', async () => {
  const kick = resolveBase(['mod', 'kick'])!.base;
  const ok: any = await bindArgs(guild, kick, ['<@123456789012345678>', 'too', 'loud']);
  assert.equal(ok.a.user.id, '123456789012345678'); assert.equal(ok.a.reason, 'too loud');
  assert.match(((await bindArgs(guild, kick, [])) as any).err, /Missing/);
  assert.equal(((await bindArgs(guild, kick, ['ghost'])) as any).err, '`user`: give a mention or user ID.');
  const gw = resolveBase(['giveaway', 'start'])!.base;
  const g: any = await bindArgs(guild, gw, tokenize('"Nitro" 10'));
  assert.equal(g.a.prize, 'Nitro'); assert.equal(g.a.minutes, 10);
  assert.match(usage('e.', gw), /^Usage: `e\.giveaway start <prize> <minutes>/);
});
