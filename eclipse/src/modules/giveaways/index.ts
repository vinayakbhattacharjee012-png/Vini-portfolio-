import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MessageFlags, SectionBuilder, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder } from 'discord.js';
import { done, gate, refuse } from '../../core/guard.js';
import { schedule } from '../../core/scheduler.js';
import type { Deps, Handler, Module } from '../../core/types.js';
import { edit, v2 } from '../../ui/componentsV2.js';
import { levelOf, wallet } from '../util.js';

export interface Gw { gid: string; ch: string; prize: string; host: string; end: number; winners: number; role?: string; minLevel: number; bonusRole?: string; bonusN: number; claimH: number; claimCh?: string; entries: Record<string, number>; ended: boolean; won: string[] }
const PAGE = 10, txt = (s: string) => new TextDisplayBuilder().setContent(s), sep = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
const btn = (id: string, l: string, s = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(l).setStyle(s);

/** Weighted draw without replacement. Accepts a list (weight 1, deduped) or {user: weight}. */
export function drawWinners(entries: string[] | Record<string, number>, n: number, r: () => number = Math.random): string[] {
  const pool = Array.isArray(entries) ? Object.fromEntries([...new Set(entries)].map((e) => [e, 1])) : { ...entries }, out: string[] = [];
  while (out.length < n && Object.keys(pool).length) {
    const ids = Object.keys(pool), total = ids.reduce((s, k) => s + pool[k], 0); let x = r() * total, pick = ids[ids.length - 1];
    for (const k of ids) { if ((x -= pool[k]) < 0) { pick = k; break; } } out.push(pick); delete pool[pick];
  }
  return out;
}
const count = (g: Gw) => Object.keys(g.entries).length;
const reqs = (g: Gw) => [g.role && `<@&${g.role}>`, g.minLevel && `level ${g.minLevel}+`].filter(Boolean).join(' · ') || 'none';

/** Live card: Section carries the Enter button as its accessory (live participant counter on the label). */
export function card(g: Gw) {
  const c = new ContainerBuilder().setAccentColor(g.ended ? 0x747f8d : 0xfee75c);
  const body = g.ended
    ? `## 🎉 ${g.prize}\n> **Hosted by:** <@${g.host}>\n> **Winners:** ${g.won.map((w) => `<@${w}>`).join(', ') || 'no valid entries'}\n> **Entries:** ${count(g)}${g.claimH && g.won.length ? `\n> **Claim:** within ${g.claimH}h${g.claimCh ? ` in <#${g.claimCh}>` : ''}` : ''}`
    : `## 🎉 ${g.prize}\n> **Hosted by:** <@${g.host}>\n> **Winners:** ${g.winners}\n> **Ends:** <t:${Math.floor(g.end / 1000)}:R>\n> **Requires:** ${reqs(g)}${g.bonusRole ? `\n> **Bonus:** <@&${g.bonusRole}> +${g.bonusN} entries` : ''}`;
  if (g.ended) c.addTextDisplayComponents(txt(body)); else c.addSectionComponents(new SectionBuilder().addTextDisplayComponents(txt(body)).setButtonAccessory(btn('giveaways:enter', `🎉 Enter Giveaway · ${count(g)}`, ButtonStyle.Success)));
  c.addSeparatorComponents(sep()).addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(btn('giveaways:pp:0', `👥 Participants (${count(g)})`)));
  return v2(c);
}
const participants = (mid: string, g: Gw, page: number) => {
  const ids = Object.keys(g.entries), pages = Math.max(1, Math.ceil(ids.length / PAGE)), p = Math.min(Math.max(0, page), pages - 1);
  const c = new ContainerBuilder().addTextDisplayComponents(txt(`## 👥 Participants (${ids.length})\n${ids.slice(p * PAGE, p * PAGE + PAGE).map((u, k) => `${p * PAGE + k + 1}. <@${u}>${g.entries[u] > 1 ? ` ×${g.entries[u]}` : ''}`).join('\n') || '> Nobody yet.'}\n-# Page ${p + 1}/${pages}`))
    .addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(btn(`giveaways:pg:${p - 1}:${mid}`, '◀').setDisabled(p === 0), btn(`giveaways:pg:${p + 1}:${mid}`, '▶').setDisabled(p >= pages - 1)));
  return v2(c, [], true);
};

async function finish(d: Pick<Deps, 'client' | 'store'>, id: string, gid?: string, reroll = false, n?: number) {
  const g = d.store.get<Gw>('giveaway', id); if (!g || (gid && g.gid !== gid) || (!reroll && g.ended)) return null; if (reroll && !g.ended) return null;
  g.ended = true; g.won = drawWinners(g.entries, n ?? g.winners); d.store.set('giveaway', id, g);
  const ch: any = d.client.channels.cache.get(g.ch), msg = await ch?.messages.fetch(id).catch(() => null);
  await msg?.edit(edit(card(g))).catch(() => {});
  const claim = g.claimH && g.won.length ? `\n🎫 Claim your prize within **${g.claimH}h**${g.claimCh ? ` by opening a ticket in <#${g.claimCh}>` : ' by contacting the host'}.` : '';
  await ch?.send({ content: g.won.length ? `${reroll ? '🔁 Reroll: ' : '🏆 '}${g.won.map((w) => `<@${w}>`).join(', ')} won **${g.prize}**!${claim}` : `No valid entries for **${g.prize}**.`, allowedMentions: { users: g.won } });
  if (g.claimH && g.won.length) schedule(d as Deps, { at: Date.now() + g.claimH * 3600_000, kind: 'gwclaim', module: 'giveaways', guildId: g.gid, data: { id } });
  return g;
}

export const H: Record<string, Handler> = {
  async 'giveaway.start'(c) {
    const min = Math.min(10080, Math.max(1, Number(c.a.minutes))), ch: any = c.channel;
    const g: Gw = { gid: c.guild.id, ch: ch.id, prize: String(c.a.prize).slice(0, 200), host: c.actor.id, end: Date.now() + min * 60_000, winners: Math.min(10, Math.max(1, Number(c.a.winners ?? 1))), role: c.a.role?.id, minLevel: Number(c.a.min_level ?? 0),
      bonusRole: c.a.bonus_role?.id, bonusN: Math.min(10, Math.max(1, Number(c.a.bonus_entries ?? 1))), claimH: Math.min(168, Math.max(0, Number(c.a.claim_hours ?? 0))), claimCh: c.a.claim_channel?.id, entries: {}, ended: false, won: [] };
    const msg = await ch.send(card(g)); c.store.set('giveaway', msg.id, g); schedule(c as any, { at: g.end, kind: 'gwend', module: 'giveaways', guildId: c.guild.id, data: { id: msg.id } }); return { content: '🎉 Giveaway started.', flags: MessageFlags.Ephemeral };
  },
  async 'giveaway.end'(c) { const g = await finish(c, String(c.a.message_id), c.guild.id); return g ? `✅ Ended: ${g.won.length ? g.won.map((w) => `<@${w}>`).join(', ') : 'no valid entries'}.` : 'No active giveaway with that message ID.'; },
  async 'giveaway.reroll'(c) { const g = await finish(c, String(c.a.message_id), c.guild.id, true, Number(c.a.winners ?? 1)); return g ? '🔁 Rerolled.' : 'Giveaway not found or not ended yet.'; },
};
export const jobs: Module['jobs'] = {
  gwend: async (j, d) => void (await finish(d, j.data.id)),
  async gwclaim(j, d) { const g = d.store.get<Gw>('giveaway', j.data.id); if (g?.won.length) await (d.client.channels.cache.get(g.ch) as any)?.send({ content: `⌛ The claim window for **${g.prize}** has closed. Unclaimed? The host can \`/giveaway reroll\`.`, allowedMentions: { parse: [] } }).catch(() => {}); },
};

export const component: Module['component'] = async (i, d) => {
  const [, kind, a, b] = i.customId.split(':'), why = gate(d, i, { feature: `giveaway.${kind}`, module: 'giveaways', ms: 700 }); if (why) return void refuse(i, why);
  const mid = kind === 'pg' ? b : i.message.id, g = d.store.get<Gw>('giveaway', mid); if (!g) return void refuse(i, 'This giveaway no longer exists.');
  if (kind === 'pp') return void i.reply(participants(mid, g, Number(a)));
  if (kind === 'pg') return void i.update(edit(participants(mid, g, Number(a))));
  if (g.ended || Date.now() > g.end) return void refuse(i, 'This giveaway has ended.');
  if (g.role && !i.member.roles.cache.has(g.role)) return void refuse(i, `You need <@&${g.role}> to enter.`);
  if (g.minLevel && levelOf(wallet(d.store, g.gid, i.user.id).xp) < g.minLevel) return void refuse(i, `You need level ${g.minLevel}+ (you are ${levelOf(wallet(d.store, g.gid, i.user.id).xp)}).`);
  if (g.entries[i.user.id]) return void refuse(i, 'You are already entered.');
  g.entries[i.user.id] = 1 + (g.bonusRole && i.member.roles.cache.has(g.bonusRole) ? g.bonusN : 0); d.store.set('giveaway', mid, g); done(d, i, 'giveaway.enter');
  await i.update(edit(card(g)));
};
