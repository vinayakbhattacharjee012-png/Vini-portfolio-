import { MessageFlags, type Message } from 'discord.js';
import type { Base } from '../../registry/catalog.js';
import { catalog } from '../../registry/defs.js';
import { direct, exec } from '../../core/dispatch.js';
import type { Module, Reply } from '../../core/types.js';

export const DEFAULT_PREFIX = 'e.';
/** Split on spaces; "quoted text" stays one argument. */
export const tokenize = (s: string) => (s.match(/"[^"]*"|\S+/g) ?? []).map((t) => t.replace(/^"|"$/g, ''));
/** Matches <@id>, <@!id>, <@&id>, <#id> or a raw snowflake. */
const ID = /^<?[@#&!]*(\d{17,20})>?$/;
const NO_TEXT = new Set(['core.eclipse.run', 'ai.workflow.run']); // these take their arguments from slash-only pickers

/** `mod kick ...` → mod/kick; `kick ...` → kick/kick (single-feature roots). */
export function resolveBase(t: string[]): { base: Base; rest: string[] } | undefined {
  const [a = '', b = ''] = t;
  const sub = catalog.base(a, b); if (sub) return { base: sub, rest: t.slice(2) };
  const solo = catalog.base(a, a); return solo ? { base: solo, rest: t.slice(1) } : undefined;
}
export const usage = (p: string, b: Base) => `Usage: \`${p}${b.root === b.name ? b.name : `${b.root} ${b.name}`} ${b.opts.map((o) => (o.req ? `<${o.n}>` : `[${o.n}]`)).join(' ')}\``;

/** Bind positional tokens to the feature's options, in declaration order. The last string option takes the rest of the line. */
export async function bindArgs(g: any, b: Base, t: string[]): Promise<{ a: Record<string, any> } | { err: string }> {
  const a: Record<string, any> = {};
  for (let k = 0, i = 0; k < b.opts.length; k++) {
    const s = b.opts[k];
    let raw = t[i];
    if (raw === undefined) { if (s.req) return { err: `Missing \`${s.n}\`.` }; continue; }
    if (s.t === 's' && k === b.opts.length - 1) { raw = t.slice(i).join(' '); i = t.length; } else i++;
    const id = ID.exec(raw)?.[1];
    switch (s.t) {
      case 'u': { const u = id ? await g.client.users.fetch(id).catch(() => null) : null; if (!u) return { err: `\`${s.n}\`: give a mention or user ID.` }; a[s.n] = u; break; }
      case 'r': { const r = id ? g.roles.cache.get(id) : undefined; if (!r) return { err: `\`${s.n}\`: give a role mention or ID.` }; a[s.n] = r; break; }
      case 'c': { const c = id ? g.channels.cache.get(id) : undefined; if (!c) return { err: `\`${s.n}\`: give a channel mention or ID.` }; a[s.n] = c; break; }
      case 'i': case 'n': { const n = Number(raw); if (!Number.isFinite(n)) return { err: `\`${s.n}\` must be a number.` }; a[s.n] = n; break; }
      case 'b': { if (!/^(true|yes|on|1|false|no|off|0)$/i.test(raw)) return { err: `\`${s.n}\` must be yes or no.` }; a[s.n] = /^(true|yes|on|1)$/i.test(raw); break; }
      default: a[s.n] = raw;
    }
  }
  return { a };
}

/** Send a handler reply as a normal message. Ephemeral and modal replies can't exist here. */
function send(m: Message, r: Reply) {
  const allowedMentions = { parse: [] as never[], repliedUser: false };
  if (!r) return;
  if (typeof r === 'string') return void m.reply({ content: r, allowedMentions }).catch(() => {});
  if ((r as any).modal) return void m.reply({ content: 'Use the slash command for this one.', allowedMentions }).catch(() => {});
  const { flags, modal, ...rest } = r as any;
  void modal;
  m.reply({ ...rest, flags: Number(flags) & MessageFlags.IsComponentsV2 ? MessageFlags.IsComponentsV2 : undefined, allowedMentions }).catch(() => {});
}

export const H = {};
export const hook: Module['hook'] = (d) => {
  d.client.on('messageCreate', async (m) => {
    if (!m.inGuild() || m.author.bot) return;
    const p = d.store.get<string>('cfg:prefix', m.guildId) ?? DEFAULT_PREFIX;
    if (!m.content.startsWith(p)) return;
    const found = resolveBase(tokenize(m.content.slice(p.length)));
    if (!found) return;
    const { base, rest } = found;
    if (NO_TEXT.has(base.handlerKey)) return void m.reply({ content: 'Use the slash command for this one.', allowedMentions: { parse: [] } }).catch(() => {});
    const bound = await bindArgs(m.guild, base, rest);
    if ('err' in bound) return void m.reply({ content: `⚠️ ${bound.err}\n${usage(p, base)}`, allowedMentions: { parse: [] } }).catch(() => {});
    const actor = m.member ?? (await m.guild.members.fetch(m.author.id).catch(() => null));
    if (!actor) return;
    send(m, await exec(d, { guild: m.guild, actor, channel: m.channel as any }, direct(base), bound.a));
  });
};
