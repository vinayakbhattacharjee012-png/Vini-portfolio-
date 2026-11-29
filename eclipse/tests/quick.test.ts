import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MessageFlags } from 'discord.js';
import { loadModule } from '../src/core/modules.js';
import { ALIASES } from '../src/modules/quick/aliases.js';
import { H, introCard } from '../src/modules/quick/index.js';
import { auditV2, mixesLegacy } from '../src/ui/componentsV2.js';

test('every alias delegates to a real existing handler', async () => {
  for (const a of ALIASES) assert.equal(typeof (await loadModule(a.to[0])).H[a.to[1]], 'function', `${a.root} -> ${a.to.join('.')}`);
});
test('ping, commands and intro are Components V2 with no legacy content', async () => {
  const client: any = { user: { username: 'Eclipse' }, ws: { ping: 42 }, guilds: { cache: new Map([['g', {}]]) } };
  for (const p of [introCard(client), await H['ping.ping']({ client } as any) as any, await H['commands.commands']({} as any) as any]) {
    assert.ok(Number(p.flags) & MessageFlags.IsComponentsV2); assert.equal(mixesLegacy(p), false);
  }
});
test('/commands groups roots into categories and stays within V2 limits', async () => {
  const p: any = await H['commands.commands']({} as any);
  const json = JSON.stringify(p.components.map((c: any) => c.toJSON()));
  assert.match(json, /Moderation/); assert.match(json, /Tools/); assert.doesNotMatch(json, /undefined/);
  assert.equal(auditV2(p.components).problems.length, 0);
});
