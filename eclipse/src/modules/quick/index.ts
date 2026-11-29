import type { Client } from 'discord.js';
import { loadModule } from '../../core/modules.js';
import { catalog } from '../../registry/defs.js';
import type { HCtx, Handler, Module } from '../../core/types.js';
import { panel, rows, THEME } from '../../ui/componentsV2.js';
import { ALIASES } from './aliases.js';

/** Mention/intro card: shown when the bot is pinged. */
export const introCard = (client: Client) => panel({ title: `Hi, I'm ${client.user?.username ?? 'Eclipse'}!`, icon: 'shield', thumbnail: true, accent: THEME.brand,
  body: [
    "I'm your server's **moderation, automod, utility and fun** bot. Run commands with **/** or just mention me.",
    '**Core features**\n> **Moderation:** /kick /ban /timeout /purge · /dashboard\n> **AutoMod:** /automod status\n> **Utility & Fun:** /ping /userinfo /afk set /poll /8ball /cointoss /rps',
    '**All commands:** `/commands`',
    rows([['Latency', `${client.ws.ping} ms`], ['Servers', client.guilds.cache.size]]),
  ] });

/** Command-group categories for /commands. Unlisted roots fall under "Other". */
const CATEGORY: Record<string, string> = {
  kick: 'Moderation', ban: 'Moderation', timeout: 'Moderation', purge: 'Moderation', mod: 'Moderation', automod: 'Moderation', warn: 'Moderation', cases: 'Moderation', dashboard: 'Moderation', antinuke: 'Security', antiraid: 'Security', staff: 'Security', trust: 'Security', verify: 'Security', backup: 'Security',
  giveaway: 'Community', poll: 'Community', afk: 'Community', panel: 'Community', welcome: 'Community', starboard: 'Community', userinfo: 'Info', info: 'Info', ping: 'Info', commands: 'Info', prefix: 'Info',
  '8ball': 'Fun', cointoss: 'Fun', rps: 'Fun', game: 'Fun', fun: 'Fun', akinator: 'Fun', anicatch: 'Fun', economy: 'Economy', shop: 'Economy', level: 'Economy',
  text: 'Tools', codec: 'Tools', analyze: 'Tools', math: 'Tools', convert: 'Tools', time: 'Tools', gen: 'Tools', color: 'Tools',
  ai: 'AI', workflow: 'AI', trigger: 'AI', remind: 'AI', ticket: 'Tickets', music: 'Music', invite: 'Admin', admin: 'Admin', eclipse: 'Admin',
};
export const H: Record<string, Handler> = {
  'ping.ping': async (c: HCtx) => panel({ title: '🏓 Pong!', icon: 'shield', accent: 0x57f287, body: [rows([['Latency', `${c.client.ws.ping} ms`], ['Servers', c.client.guilds.cache.size]])] }),
  'commands.commands': async () => {
    const roots = [...new Set(catalog.bases.map((b) => b.root))];
    const groups = new Map<string, string[]>();
    for (const r of roots) { const g = CATEGORY[r] ?? 'Other'; groups.set(g, [...(groups.get(g) ?? []), `\`/${r}\``]); }
    return panel({ title: 'Commands', icon: 'shield', accent: THEME.brand, footer: 'Type / for details · or use the prefix e.',
      body: [...groups].map(([g, list]) => `**${g}**\n> ${list.join(' · ')}`) });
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
