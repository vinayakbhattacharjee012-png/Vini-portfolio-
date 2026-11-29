import type { Client } from 'discord.js';
import { loadModule } from '../../core/modules.js';
import { catalog } from '../../registry/defs.js';
import type { HCtx, Handler, Module } from '../../core/types.js';
import { panel, rows } from '../../ui/componentsV2.js';
import { ALIASES } from './aliases.js';

/** Mention/intro card: shown when the bot is pinged. */
export const introCard = (client: Client) => panel({ title: `Hi, I'm ${client.user?.username ?? 'Eclipse'}!`, icon: 'shield', thumbnail: true, accent: 0x5865f2,
  body: [
    "I'm your server's **moderation, automod, utility and fun** bot. Run commands with **/** or just mention me.",
    '**Core features**\n> **Moderation:** /kick /ban /timeout /purge · /dashboard\n> **AutoMod:** /automod status\n> **Utility & Fun:** /ping /userinfo /afk set /poll /8ball /cointoss /rps',
    '**All commands:** `/commands`',
    rows([['Latency', `${client.ws.ping} ms`], ['Servers', client.guilds.cache.size]]),
  ] });

export const H: Record<string, Handler> = {
  'ping.ping': async (c: HCtx) => panel({ title: '🏓 Pong!', icon: 'shield', accent: 0x57f287, body: [rows([['Latency', `${c.client.ws.ping} ms`], ['Servers', c.client.guilds.cache.size]])] }),
  'commands.commands': async () => {
    const roots = [...new Set(catalog.bases.map((b) => b.root))].sort();
    return panel({ title: 'Commands', icon: 'shield', body: [roots.map((r) => `\`/${r}\``).join(' · ') + '\n-# Type `/` to see each group’s subcommands.'] });
  },
};
for (const a of ALIASES) H[`${a.root}.${a.name}`] = async (c) => {
  const h = (await loadModule(a.to[0])).H[a.to[1]];
  return h ? h(c) : '⚠️ Feature not wired.';
};

export const hook: Module['hook'] = (d) => {
  d.client.on('messageCreate', async (m) => {
    if (!m.inGuild() || m.author.bot || !d.client.user || !m.mentions.has(d.client.user)) return;
    if (d.limiter.cooldown(`mention:${m.channelId}`, 10_000)) return;
    await m.reply({ ...introCard(d.client), allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
  });
};
