# Eclipse: 10 new security & growth modules (code)

Apply everything at once from the repo root: `git apply eclipse-10-modules.patch`. This file shows the same changes file by file.

**12 new files** and **17 edited files**. New files are shown in full; edited files as diffs (`-` removed, `+` added).

## New files

### `bot/src/modules/antiscam/index.ts`

```ts
import { PermissionFlagsBits as P } from 'discord.js';
import type { Handler, Module } from '../../core/types.ts';
import { incident } from '../security/index.ts';
import { isExempt } from '../security/shield.ts';
import { panel, rows, STATUS } from '../../ui/componentsV2.ts';
import { attachmentFlag, normalizeDomain, scamReason } from './scan.ts';

export interface ScamCfg { on: boolean; executables: boolean; whitelist: string[]; timeoutMin: number }
export const cfgOf = (s: any, gid: string): ScamCfg => ({ on: false, executables: true, whitelist: [], timeoutMin: 10, ...(s.get('cfg:antiscam', gid) ?? {}) });
const save = (s: any, gid: string, c: ScamCfg) => s.set('cfg:antiscam', gid, c);
const card = (c: ScamCfg) => panel({ title: 'Anti-scam filter', badge: c.on ? STATUS.on : STATUS.off, accent: c.on ? 0x57f287 : 0x747f8d, ephemeral: true,
  body: [rows([['Scam & lookalike links', 'blocked'], ['Dangerous attachments', c.executables ? 'blocked (.exe .scr .bat .vbs .msi .ps1 …)' : 'allowed'], ['Punishment', `delete message + timeout ${c.timeoutMin} min`], ['Whitelisted domains', c.whitelist.length ? c.whitelist.slice(0, 15).join(', ') : '—']]), '> Staff and whitelisted members are never filtered.'] });

export const H: Record<string, Handler> = {
  async 'antiscam.enable'(c) {
    const cfg = cfgOf(c.store, c.guild.id); cfg.on = c.a.enabled === undefined ? true : !!c.a.enabled;
    if (c.a.timeout_minutes !== undefined) cfg.timeoutMin = Math.min(1440, Math.max(1, Math.floor(Number(c.a.timeout_minutes)) || 10));
    if (cfg.on && !c.me.permissions.has(P.ManageMessages)) return '⛔ I need **Manage Messages** to delete scam messages.';
    save(c.store, c.guild.id, cfg); return card(cfg);
  },
  async 'antiscam.toggle-executables'(c) { const cfg = cfgOf(c.store, c.guild.id); cfg.executables = !cfg.executables; save(c.store, c.guild.id, cfg); return card(cfg); },
  async 'antiscam.whitelist-domain'(c) {
    const host = normalizeDomain(String(c.a.domain)); if (!host) return '⛔ Give a domain like `example.com`.';
    const cfg = cfgOf(c.store, c.guild.id);
    if (c.a.remove) cfg.whitelist = cfg.whitelist.filter((x) => x !== host);
    else { if (cfg.whitelist.length >= 50) return '⛔ The whitelist is full (50 domains).'; cfg.whitelist = [...new Set([...cfg.whitelist, host])]; }
    save(c.store, c.guild.id, cfg); return card(cfg);
  },
  async 'antiscam.status'(c) { return card(cfgOf(c.store, c.guild.id)); },
};

const alerted = new Map<string, number>(); // memory only: one alert per user per 30s
export const hook: Module['hook'] = (d) => {
  d.client.on('messageCreate', async (m) => {
    if (!m.inGuild() || m.author.bot) return;
    const cfg = cfgOf(d.store, m.guildId); if (!cfg.on) return;
    const g = m.guild, member = m.member ?? (await g.members.fetch(m.author.id).catch(() => null));
    if (!member || member.permissions.has(P.ManageMessages) || isExempt(d.store, g, member)) return;
    let reason: string | null = null;
    if (cfg.executables) for (const a of m.attachments.values()) { reason = attachmentFlag(a.name ?? ''); if (reason) break; }
    if (!reason && m.content) reason = scamReason(m.content, cfg.whitelist);
    if (!reason) return;
    await m.delete().catch(() => {});
    const now = Date.now(), key = `${g.id}:${m.author.id}`;
    for (const [k, t] of alerted) if (now - t > 30_000) alerted.delete(k);
    if (alerted.has(key)) return;
    alerted.set(key, now);
    const timedOut = member.moderatable && await member.timeout(cfg.timeoutMin * 60_000, `anti-scam: ${reason}`.slice(0, 500)).then(() => true, () => false);
    await incident(d, g, 'antiscam', m.author.id, `${reason} → message deleted; ${timedOut ? `timed out ${cfg.timeoutMin} min` : 'not timed out (above my role or missing permission)'}`, { title: '🎣 Anti-scam blocked a message', label: 'Anti-scam' });
  });
};
```

### `bot/src/modules/antiscam/scan.ts`

```ts
import { domainToASCII, domainToUnicode } from 'node:url';

/** Pure scanners for scam links and dangerous attachments (unit-tested without Discord). */
const EXEC_EXT = new Set(['exe', 'scr', 'bat', 'cmd', 'vbs', 'vbe', 'msi', 'ps1', 'jar', 'lnk', 'com', 'hta', 'pif', 'dll', 'reg', 'iso', 'img', 'cab']);
const DECOY_EXT = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png', 'gif', 'txt', 'mp3', 'mp4', 'zip', 'rar', '7z']);
export function attachmentFlag(name: string): string | null {
  const parts = name.toLowerCase().trim().split('.');
  if (parts.length < 2) return null;
  const ext = parts[parts.length - 1], prev = parts[parts.length - 2];
  if (!EXEC_EXT.has(ext)) return null;
  return parts.length > 2 && DECOY_EXT.has(prev) ? `disguised executable (.${prev}.${ext})` : `dangerous file type (.${ext})`;
}

const OFFICIAL = ['discord.com', 'discord.gg', 'discordapp.com', 'discordapp.net', 'discord.media', 'discord.gift', 'discordstatus.com', 'discord.new', 'discord.js', 'discord.js.org', 'discordjs.guide', 'discordjs.dev', 'steampowered.com', 'steamcommunity.com', 'steamstatic.com', 'roblox.com', 'rbxcdn.com', 'epicgames.com', 'paypal.com', 'paypal.me', 'binance.com'];
const BRANDS = ['discord', 'discordapp', 'steamcommunity', 'steampowered', 'epicgames', 'paypal', 'binance', 'roblox']; // ≥ 6 letters so 1-edit matches stay precise
const SUSPICIOUS_TLD = new Set(['gift', 'gifts', 'click', 'xyz', 'top', 'ru', 'tk', 'ml', 'ga', 'cf', 'gq', 'ws', 'cc', 'pw', 'icu', 'link', 'live', 'fun', 'club', 'site', 'online', 'shop', 'store', 'lol', 'support', 'help']);
const FILE_LIKE_TLD = new Set(['js', 'ts', 'py', 'rs', 'go', 'md', 'json', 'txt', 'png', 'jpg', 'gif', 'exe', 'zip', 'html', 'css']);
const PHISH_LABEL = /(?:discord|steam|nitro|roblox)[-_]?(?:gift|nitro|free|promo|giveaway|airdrop|verify|login|support|drop|claim)|(?:free|get|claim)[-_]?(?:discord|nitro)/;
const SCAM_PHRASE = /free\s+(?:discord\s+)?nitro|nitro\s+(?:gift|giveaway|for\s+free)|claim\s+your\s+(?:nitro|gift|reward|prize)|steam\s+(?:gift|giveaway)|you(?:'ve|\s+have)\s+been\s+gifted/i;

const URL_RE = /(?:https?:\/\/|www\.)([^\s/?#<>()"'`|\\]+)/gi;
const BARE_RE = /(?<![@\w.-])((?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,24})(?![\w-])/giu;
/** Hostnames mentioned in a message (explicit links plus bare domains). `https://discord.com@evil.ru` yields evil.ru. */
export function hostsOf(text: string): string[] {
  const out = new Set<string>();
  const add = (raw: string) => {
    let h = raw.split('@').pop()!.replace(/:\d+$/, '').replace(/[.,;:!?]+$/, '').toLowerCase().replace(/^www\./, '');
    if (!h.includes('.')) return;
    if (FILE_LIKE_TLD.has(h.split('.').pop()!)) return;
    out.add(h);
  };
  for (const m of text.matchAll(URL_RE)) add(m[1]);
  for (const m of text.matchAll(BARE_RE)) add(m[1]);
  return [...out].slice(0, 10);
}

const fold = (s: string) => s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd')
  .replace(/[0]/g, 'o').replace(/[3]/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/[7]/g, 't').replace(/[1|]/g, 'i').replace(/l/g, 'i').replace(/ı/g, 'i');
const dist = (a: string, b: string): number => {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length];
};
const underDomain = (host: string, d: string) => host === d || host.endsWith('.' + d);

/** Why a hostname looks like a phishing/lookalike domain, or null. Official domains and the server's whitelist always pass. */
export function lookalike(rawHost: string, whitelist: string[] = []): string | null {
  const ascii = domainToASCII(rawHost.toLowerCase());
  if (!ascii) return null;
  if (whitelist.some((w) => underDomain(ascii, w.toLowerCase())) || OFFICIAL.some((o) => underDomain(ascii, o))) return null;
  const uni = domainToUnicode(ascii), labels = ascii.split('.');
  if (/[^\x00-\x7f]/.test(uni) || labels.some((l) => l.startsWith('xn--'))) return `Unicode lookalike domain (${uni})`;
  if (labels.length < 2) return null;
  const sld = labels[labels.length - 2], tld = labels[labels.length - 1];
  if (labels.slice(0, -2).some((l) => BRANDS.includes(l))) return 'a trusted brand name placed in front of someone else\'s domain';
  for (const b of BRANDS) {
    if (sld === b) { if (SUSPICIOUS_TLD.has(tld)) return `${b} name on an unofficial domain`; continue; }
    if (dist(fold(sld), fold(b)) <= 1) return `lookalike of ${b}`;
  }
  return PHISH_LABEL.test(sld) ? 'phishing-style domain' : null;
}

/** Reason a message should be blocked, or null. */
export function scamReason(content: string, whitelist: string[] = []): string | null {
  if (/https?:\/\/[^\s/?#]*@/i.test(content)) return 'link hides its real destination (user@host trick)';
  const hosts = hostsOf(content);
  for (const h of hosts) { const r = lookalike(h, whitelist); if (r) return `${r}: ${h}`; }
  return hosts.length && SCAM_PHRASE.test(content) ? 'free-Nitro style scam message' : null;
}

/** Accepts `example.com` or `https://example.com/path`; returns the bare hostname or null. */
export function normalizeDomain(raw: string): string | null {
  try {
    const h = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `http://${raw.trim()}`).hostname.toLowerCase();
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) && !/^\d+(\.\d+){3}$/.test(h) && h.length <= 253 ? h : null;
  } catch { return null; }
}
```

### `bot/src/modules/cleanup/index.ts`

```ts
import { version as djsVersion } from 'discord.js';
import { MODULE_NAMES } from '../../core/modules.ts';
import { schedule } from '../../core/scheduler.ts';
import type { Deps, Handler, Module } from '../../core/types.ts';
import { panel, rows } from '../../ui/componentsV2.ts';

export const DAY = 86_400_000, GIVEAWAY_KEEP_MS = 14 * DAY, GONE_KEEP_MS = 14 * DAY, INTERVAL_MS = 6 * 3_600_000, DB_BUDGET_MB = 500;
export interface CleanupReport { giveaways: number; tickets: number; expired: number; goneGuilds: number; goneRecords: number }
export const total = (r: CleanupReport) => r.giveaways + r.tickets + r.expired + r.goneRecords;

/** Prune stale records. `dry` only counts. Guild data is purged only after the bot has been out of that guild for 14 days
 * (guildDelete marker), so a Discord outage or cache gap can never erase a live server's settings. */
export function runCleanup(d: Pick<Deps, 'client' | 'store'>, now = Date.now(), dry = false): CleanupReport {
  const rep: CleanupReport = { giveaways: 0, tickets: 0, expired: 0, goneGuilds: 0, goneRecords: 0 };
  const del = (c: string, k: string) => { if (!dry) d.store.del(c, k); };
  for (const [id, g] of d.store.entries<any>('giveaway')) if ((g.ended || g.cancelled) && (g.end ?? g.startedAt ?? 0) < now - GIVEAWAY_KEEP_MS) { rep.giveaways++; del('giveaway', id); }
  for (const [chId, t] of d.store.entries<any>('ticket')) { const g = d.client.guilds.cache.get(t.gid); if (g && g.channels.cache.size > 0 && !g.channels.cache.has(chId)) { rep.tickets++; del('ticket', chId); } }
  const names = new Set(d.store.names());
  for (const col of ['vchal', 'trade', 'actrade']) if (names.has(col)) for (const [k, v] of d.store.entries<any>(col)) if (v?.exp && v.exp < now) { rep.expired++; del(col, k); }
  for (const [gid, since] of d.store.entries<number>('guildGone')) {
    if (d.client.guilds.cache.has(gid)) { del('guildGone', gid); continue; } // the bot came back
    if (now - since < GONE_KEEP_MS) continue;
    for (const col of d.store.names()) {
      if (col === 'guildGone') continue;
      for (const [k, v] of d.store.entries<any>(col)) if (k === gid || k.startsWith(`${gid}:`) || v?.gid === gid || v?.guildId === gid) { rep.goneRecords++; del(col, k); }
    }
    rep.goneGuilds++; del('guildGone', gid);
  }
  return rep;
}

const uptime = (s: number) => `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const lines = (r: CleanupReport) => `> Finished giveaways: **${r.giveaways}**\n> Orphaned tickets: **${r.tickets}**\n> Expired challenges/offers: **${r.expired}**\n> Servers the bot left (14+ days): **${r.goneGuilds}** (${r.goneRecords} records)`;

export const H: Record<string, Handler> = {
  async 'cleanup-stale.cleanup-stale'(c) {
    const before = runCleanup(c, Date.now(), true); if (!total(before)) return panel({ title: 'Cleanup', badge: '✅ Nothing to clean', accent: 0x57f287, ephemeral: true, body: ['> No stale records found.'] });
    if (!(await c.confirm(`Delete ${total(before)} stale records?\n${lines(before).replaceAll('> ', '')}`))) return;
    const size = c.store.approxBytes(), r = runCleanup(c); c.store.flush();
    return panel({ title: 'Cleanup done', badge: `${total(r)} records removed`, accent: 0x57f287, ephemeral: true, body: [lines(r), `-# Saved data: ${mb(size)} → ${mb(c.store.approxBytes())}`] });
  },
  async 'botstats.botstats'(c) {
    const cl = c.client, m = process.memoryUsage(), bytes = c.store.approxBytes(), off = (c.store.get<any>('cfg:cfg', c.guild.id)?.disabled ?? []).length;
    const members = cl.guilds.cache.reduce((n, g) => n + g.memberCount, 0);
    return panel({ title: 'Bot stats', accent: 0x5865f2, ephemeral: true, body: [
      rows([['Servers', cl.guilds.cache.size.toLocaleString()], ['Members (all servers)', members.toLocaleString()], ['Modules', `${MODULE_NAMES.length} total · ${off} disabled here`], ['Uptime', uptime(process.uptime())], ['Latency', `${cl.ws.ping} ms`]]),
      rows([['RAM', `${mb(m.rss)} (heap ${mb(m.heapUsed)})`], ['Cached', `${cl.channels.cache.size} channels · ${cl.users.cache.size} users`], ['Storage', `${c.store.backend} · ${mb(bytes)} (${((bytes / 1048576 / DB_BUDGET_MB) * 100).toFixed(2)}% of ${DB_BUDGET_MB} MB)`], ['Runtime', `Node ${process.version} · discord.js ${djsVersion}`]]),
    ] });
  },
};

export const jobs: Module['jobs'] = {
  async cleanup(_j, d) {
    try { const r = runCleanup(d); if (total(r)) console.log('[cleanup]', JSON.stringify(r)); }
    finally { schedule(d, { at: Date.now() + INTERVAL_MS, kind: 'cleanup', module: 'cleanup', guildId: '*', data: {} }); }
  },
};

export const hook: Module['hook'] = (d) => {
  d.client.on('guildDelete', (g) => { if (g.available !== false) d.store.set('guildGone', g.id, Date.now()); }); // outages (available=false) are ignored
  d.client.on('guildCreate', (g) => d.store.del('guildGone', g.id));
  if (!d.store.entries<any>('jobs').some(([, j]) => j.kind === 'cleanup')) schedule(d, { at: Date.now() + INTERVAL_MS, kind: 'cleanup', module: 'cleanup', guildId: '*', data: {} }); // one recurring job, survives restarts
};
```

### `bot/src/modules/firewall/index.ts`

```ts
import { AuditLogEvent as A, PermissionFlagsBits as P } from 'discord.js';
import type { Handler, Module } from '../../core/types.ts';
import { incident } from '../security/index.ts';
import { cfgOf as secCfg } from '../security/engine.ts';
import { applyAction, isExempt } from '../security/shield.ts';
import { panel, rows, STATUS } from '../../ui/componentsV2.ts';

export type BotMode = 'allow' | 'quarantine' | 'ban';
export interface FirewallCfg { webhooks: boolean; bot: BotMode }
export const BOT_MODES: BotMode[] = ['allow', 'quarantine', 'ban'];
export const cfgOf = (s: any, gid: string): FirewallCfg => ({ webhooks: false, bot: 'allow', ...(s.get('cfg:firewall', gid) ?? {}) });
const card = (c: FirewallCfg) => panel({ title: 'Webhook & bot firewall', badge: c.webhooks || c.bot !== 'allow' ? STATUS.on : STATUS.off, accent: c.webhooks || c.bot !== 'allow' ? 0x57f287 : 0x747f8d, ephemeral: true,
  body: [rows([['Webhook guard', c.webhooks ? 'on: unauthorized webhooks are deleted at once' : 'off'], ['Bot guard', c.bot === 'allow' ? 'allow (anti-nuke rules still apply)' : `${c.bot}: unapproved bots and the member who added them`]]), '> Trusted: the owner, Extra Owners and anti-nuke-whitelisted members. Approve a bot first with `/antinuke approvebot`.'] });

export const H: Record<string, Handler> = {
  async 'webhookguard.enable'(c) {
    const cfg = cfgOf(c.store, c.guild.id), on = c.a.enabled === undefined ? true : !!c.a.enabled;
    if (on && !(c.me.permissions.has(P.ManageWebhooks) && c.me.permissions.has(P.ViewAuditLog))) return '⛔ I need **Manage Webhooks** and **View Audit Log**.';
    cfg.webhooks = on; c.store.set('cfg:firewall', c.guild.id, cfg); return card(cfg);
  },
  async 'webhookguard.status'(c) { return card(cfgOf(c.store, c.guild.id)); },
  async 'botguard.botguard'(c) {
    const mode = String(c.a.mode).toLowerCase() as BotMode; if (!BOT_MODES.includes(mode)) return `⛔ mode: ${BOT_MODES.join(' | ')}`;
    if (mode !== 'allow' && !c.me.permissions.has(P.ViewAuditLog)) return '⛔ I need **View Audit Log** to find who added a bot.';
    if (mode === 'quarantine' && !secCfg(c.store, c.guild.id).quarantine) return '⛔ Set a quarantine role first with `/antinuke role`.';
    const cfg = cfgOf(c.store, c.guild.id); cfg.bot = mode; c.store.set('cfg:firewall', c.guild.id, cfg); return card(cfg);
  },
};

const seen: string[] = []; // audit entries already handled (memory only, last 200)
const firstTime = (id: string) => { if (seen.includes(id)) return false; seen.push(id); if (seen.length > 200) seen.shift(); return true; };

export const hook: Module['hook'] = (d) => {
  d.client.on('webhooksUpdate', async (ch: any) => {
    if (!ch?.guild) return;
    const g = ch.guild, cfg = cfgOf(d.store, g.id); if (!cfg.webhooks) return;
    if (!g.members.me?.permissions.has(P.ViewAuditLog) || !g.members.me.permissions.has(P.ManageWebhooks)) return;
    const logs = await g.fetchAuditLogs({ type: A.WebhookCreate, limit: 5 }).catch(() => null);
    for (const e of logs?.entries.values() ?? []) {
      if (Date.now() - e.createdTimestamp > 15_000 || !e.executorId || e.executorId === d.client.user?.id || !firstTime(e.id)) continue;
      const m = await g.members.fetch(e.executorId).catch(() => null);
      if (m && isExempt(d.store, g, m, 1)) continue; // trusted: owner, Extra Owner+, whitelisted
      const w = (await ch.fetchWebhooks?.().catch(() => null))?.get(e.targetId ?? '');
      const gone = w ? await w.delete(`webhook firewall: created by an unauthorized member (${e.executorId})`).then(() => true, () => false) : false;
      await incident(d, g, 'webhookguard', e.executorId, `webhook ${w ? `"${w.name}" ` : ''}in <#${ch.id}> ${gone ? 'deleted' : 'could not be deleted'}`, { title: '🪝 Unauthorized webhook', label: 'Webhook firewall' });
    }
  });

  d.client.on('guildMemberAdd', async (m) => {
    if (!m.user.bot) return;
    const g = m.guild, cfg = cfgOf(d.store, g.id);
    if (cfg.bot === 'allow' || secCfg(d.store, g.id).approvedBots.includes(m.id)) return;
    const logs = g.members.me?.permissions.has(P.ViewAuditLog) ? await g.fetchAuditLogs({ type: A.BotAdd, limit: 5 }).catch(() => null) : null;
    const entry = logs?.entries.find((e) => e.targetId === m.id && Date.now() - e.createdTimestamp < 30_000);
    const adder = entry?.executorId ? await g.members.fetch(entry.executorId).catch(() => null) : null;
    const botOut = await applyAction(d, g, m, cfg.bot, 'bot firewall: unapproved bot');
    const addOut = !adder ? 'adder unknown (audit log unavailable)' : isExempt(d.store, g, adder, 1) ? 'adder is trusted, not punished' : await applyAction(d, g, adder, cfg.bot, `bot firewall: added unapproved bot ${m.user.tag}`);
    await incident(d, g, 'botguard', adder?.id ?? m.id, `unapproved bot **${m.user.tag}** → ${botOut}. Added by ${adder ? `<@${adder.id}>` : 'unknown'} → ${addOut}`, { title: '🤖 Unapproved bot blocked', label: 'Bot firewall' });
  });
};
```

### `bot/src/modules/honeypot/index.ts`

```ts
import { PermissionFlagsBits as P } from 'discord.js';
import type { Handler, Module } from '../../core/types.ts';
import { incident } from '../security/index.ts';
import { cfgOf as secCfg } from '../security/engine.ts';
import { ACTIONS, applyAction, isAction, isExempt, type Action } from '../security/shield.ts';
import { panel, rows, STATUS } from '../../ui/componentsV2.ts';

export interface HoneypotCfg { on: boolean; channel?: string; action: Action }
export const cfgOf = (s: any, gid: string): HoneypotCfg => ({ on: false, action: 'ban', ...(s.get('cfg:honeypot', gid) ?? {}) });
const status = (c: HoneypotCfg, quarantineSet: boolean) => panel({ title: 'Honeypot trap', badge: c.on ? STATUS.on : STATUS.off, accent: c.on ? 0x57f287 : 0x747f8d, ephemeral: true,
  body: [rows([['Trap channel', c.channel ? `<#${c.channel}>` : '—'], ['Punishment', c.action]]), c.action === 'quarantine' && !quarantineSet ? '> ⚠️ No quarantine role is set. Run `/antinuke role` or offenders will only be flagged.' : '> Anyone who posts in the trap channel is punished. Staff and whitelisted members are exempt.'] });

export const H: Record<string, Handler> = {
  async 'honeypot.setup'(c) {
    const ch: any = c.a.channel;
    if (!ch?.isSendable?.() || !ch.guild) return '⛔ Pick a text channel I can send in.';
    if (!c.me.permissions.has(P.ManageMessages)) return '⛔ I need **Manage Messages** to delete messages in the trap.';
    const cfg = cfgOf(c.store, c.guild.id); cfg.channel = ch.id; cfg.on = true; c.store.set('cfg:honeypot', c.guild.id, cfg);
    await ch.send({ content: '🍯 **Do not post in this channel.** It is a security trap: anyone who sends a message here is automatically punished.', allowedMentions: { parse: [] } }).catch(() => {});
    return status(cfg, !!secCfg(c.store, c.guild.id).quarantine);
  },
  async 'honeypot.action'(c) {
    const a = String(c.a.action).toLowerCase(); if (!isAction(a)) return `⛔ action: ${ACTIONS.join(' | ')}`;
    const cfg = cfgOf(c.store, c.guild.id); cfg.action = a; c.store.set('cfg:honeypot', c.guild.id, cfg); return status(cfg, !!secCfg(c.store, c.guild.id).quarantine);
  },
  async 'honeypot.disable'(c) { const cfg = cfgOf(c.store, c.guild.id); cfg.on = false; c.store.set('cfg:honeypot', c.guild.id, cfg); return '⚫ Honeypot disabled. The channel and settings are kept.'; },
  async 'honeypot.status'(c) { return status(cfgOf(c.store, c.guild.id), !!secCfg(c.store, c.guild.id).quarantine); },
};

const recent = new Map<string, number>(); // user → last punished (ms). Memory only, pruned on use: no database writes.
export const hook: Module['hook'] = (d) => {
  d.client.on('messageCreate', async (m) => {
    if (!m.inGuild() || m.author.bot) return;
    const cfg = cfgOf(d.store, m.guildId);
    if (!cfg.on || m.channelId !== cfg.channel) return;
    const g = m.guild, member = m.member ?? (await g.members.fetch(m.author.id).catch(() => null));
    if (!member || isExempt(d.store, g, member)) return;
    await m.delete().catch(() => {});
    const now = Date.now(), key = `${g.id}:${m.author.id}`;
    for (const [k, t] of recent) if (now - t > 60_000) recent.delete(k);
    if (recent.has(key)) return; // a spray of messages is punished once
    recent.set(key, now);
    const out = await applyAction(d, g, member, cfg.action, 'honeypot: posted in the trap channel');
    await incident(d, g, 'honeypot', m.author.id, `posted in <#${cfg.channel}> → ${out}`, { title: '🍯 Honeypot triggered', label: 'Honeypot trap' });
  });
};
```

### `bot/src/modules/invites/index.ts`

```ts
import { PermissionFlagsBits as P, type Guild } from 'discord.js';
import type { Handler, Module } from '../../core/types.ts';
import { panel, rows, STATUS } from '../../ui/componentsV2.ts';
import { PSEUDO, active, boundedSet, bump, diffInvites, type InvSnap, type Stat } from './track.ts';

export interface InviteCfg { on: boolean; log?: string }
const cfgOf = (s: any, gid: string): InviteCfg => ({ on: false, ...(s.get('cfg:invites', gid) ?? {}) });
const stats = (s: any, gid: string): Record<string, Stat> => s.get('invstats', gid) ?? {};
const who = (id: string) => (id === PSEUDO.vanity ? 'the vanity URL' : id === PSEUDO.unknown ? 'an unknown invite' : `<@${id}>`);

// In-memory working state: never written to the database. Only compact counters are saved.
const snaps = new Map<string, Map<string, InvSnap>>(), vanity = new Map<string, number>();
async function snapshot(g: Guild): Promise<boolean> {
  if (!g.members.me?.permissions.has(P.ManageGuild)) return false;
  const inv = await g.invites.fetch().catch(() => null); if (!inv) return false;
  snaps.set(g.id, new Map([...inv.values()].slice(0, 500).map((i) => [i.code, { uses: i.uses ?? 0, inviter: i.inviterId ?? null }])));
  if (g.vanityURLCode) { const v = await g.fetchVanityData().catch(() => null); if (v) vanity.set(g.id, v.uses); }
  return true;
}

export const H: Record<string, Handler> = {
  async 'invitelog.invitelog'(c) {
    const ch: any = c.a.channel; if (!ch?.isSendable?.() || !ch.guild) return '⛔ Pick a text channel I can send in.';
    const cfg = cfgOf(c.store, c.guild.id); cfg.on = c.a.enabled === undefined ? true : !!c.a.enabled; cfg.log = ch.id; c.store.set('cfg:invites', c.guild.id, cfg);
    const ok = cfg.on ? await snapshot(c.guild) : true;
    return panel({ title: 'Invite tracker', badge: cfg.on ? STATUS.on : STATUS.off, accent: cfg.on ? 0x57f287 : 0x747f8d, ephemeral: true,
      body: [rows([['Log channel', `<#${ch.id}>`], ['Tracking', cfg.on ? 'joins and leaves, with who invited each member' : 'off']]), ok ? '> Invite codes are tracked from now on; older joins are unknown.' : '> ⚠️ I need **Manage Server** to read invites. Tracking will not work until I have it.'] });
  },
  async 'invites.invites'(c) {
    const u = c.a.user ?? c.actor.user, s = stats(c.store, c.guild.id)[u.id] ?? { j: 0, l: 0, f: 0, r: 0 }, by = (c.store.get('invmap', c.guild.id) ?? {})[u.id] as string | undefined;
    return panel({ title: `Invites · ${u.username}`, accent: 0x5865f2, body: [rows([['Joined through them', s.j], ['Still in the server', active(s)], ['Left', s.l], ['Left within 10 min (fake)', s.f], ['Rejoins', s.r]]), by ? `> Invited by ${who(by)}` : '> Who invited this member is unknown.'] });
  },
  async 'invite-leaderboard.invite-leaderboard'(c) {
    const st = stats(c.store, c.guild.id), top = Object.entries(st).filter(([id]) => !id.startsWith('~')).sort((a, b) => active(b[1]) - active(a[1]) || b[1].j - a[1].j).slice(0, 10);
    const v = st[PSEUDO.vanity], un = st[PSEUDO.unknown];
    return panel({ title: 'Invite leaderboard', accent: 0x5865f2, body: [top.map(([id, s], i) => `> **${i + 1}.** <@${id}> · ${active(s)} active · ${s.j} joined · ${s.l} left`).join('\n') || '> No tracked invites yet. Turn it on with `/invitelog`.', `-# Vanity URL: ${v?.j ?? 0} joins · Unknown invites: ${un?.j ?? 0} joins`] });
  },
};

export const hook: Module['hook'] = (d) => {
  void (async () => { for (const g of d.client.guilds.cache.values()) if (cfgOf(d.store, g.id).on) { await snapshot(g); await new Promise((r) => setTimeout(r, 400)); } })(); // staggered baseline

  d.client.on('inviteCreate', (inv) => { const id = inv.guild?.id; if (id) snaps.get(id)?.set(inv.code, { uses: inv.uses ?? 0, inviter: inv.inviterId ?? null }); });

  d.client.on('guildMemberAdd', async (m) => {
    const g = m.guild, cfg = cfgOf(d.store, g.id); if (!cfg.on || m.user.bot) return;
    let by: string | null = null, code: string | undefined;
    const inv = g.members.me?.permissions.has(P.ManageGuild) ? await g.invites.fetch().catch(() => null) : null;
    if (inv) {
      const after = [...inv.values()].slice(0, 500).map((i) => ({ code: i.code, uses: i.uses, inviter: i.inviterId ?? null }));
      const hit = diffInvites(snaps.get(g.id) ?? new Map(), after);
      snaps.set(g.id, new Map(after.map((i) => [i.code, { uses: i.uses ?? 0, inviter: i.inviter }])));
      if (hit) { by = hit.inviter ?? PSEUDO.unknown; code = hit.code; }
      else if (g.vanityURLCode) { const v = await g.fetchVanityData().catch(() => null); if (v && v.uses > (vanity.get(g.id) ?? v.uses)) by = PSEUDO.vanity; if (v) vanity.set(g.id, v.uses); }
    }
    by ??= PSEUDO.unknown;
    const map: Record<string, string> = d.store.get('invmap', g.id) ?? {}, rejoin = m.id in map, st = stats(d.store, g.id);
    bump(st, by, rejoin ? 'r' : 'j'); boundedSet(map, m.id, by, 1000);
    d.store.set('invstats', g.id, st); d.store.set('invmap', g.id, map);
    const ageDays = (Date.now() - m.user.createdTimestamp) / 86_400_000, flags = [rejoin && 'rejoin', ageDays < 3 && 'new account (possible alt)'].filter(Boolean).join(' · ');
    const ch: any = cfg.log && g.channels.cache.get(cfg.log);
    if (ch?.isSendable()) await ch.send(panel({ title: '📥 Member joined', accent: 0x57f287, thumbnail: false, body: [rows([['Member', `<@${m.id}> (${m.user.tag})`], ['Invited by', who(by)], ...(code ? [['Code', `\`${code}\``] as [string, string]] : []), ['Account created', `<t:${Math.floor(m.user.createdTimestamp / 1000)}:R>`]]) + (flags ? `\n> ⚠️ ${flags}` : '')] })).catch(() => {});
  });

  d.client.on('guildMemberRemove', async (m) => {
    const g = m.guild, cfg = cfgOf(d.store, g.id); if (!cfg.on || m.user.bot) return;
    const by = (d.store.get('invmap', g.id) ?? {})[m.id] as string | undefined; if (!by) return;
    const st = stats(d.store, g.id); bump(st, by, 'l'); if (m.joinedTimestamp && Date.now() - m.joinedTimestamp < 600_000) bump(st, by, 'f'); d.store.set('invstats', g.id, st);
    const ch: any = cfg.log && g.channels.cache.get(cfg.log);
    if (ch?.isSendable()) await ch.send(panel({ title: '📤 Member left', accent: 0xed4245, thumbnail: false, body: [rows([['Member', `<@${m.id}> (${m.user.tag})`], ['Was invited by', who(by)]])] })).catch(() => {});
  });
};
```

### `bot/src/modules/invites/track.ts`

```ts
/** Pure invite-attribution helpers (unit-tested without Discord). */
export interface InvSnap { uses: number; inviter: string | null }
export interface Stat { j: number; l: number; f: number; r: number } // joins, leaves, fake (left within 10 min), rejoins
export const PSEUDO = { vanity: '~v', unknown: '~u' } as const;

/** Which invite was used: the one whose use-count rose most; else the only invite that vanished (hit its max uses). */
export function diffInvites(before: Map<string, InvSnap>, after: { code: string; uses: number | null; inviter: string | null }[]): { code: string; inviter: string | null } | null {
  let best: { code: string; inviter: string | null; delta: number } | null = null;
  for (const i of after) { const delta = (i.uses ?? 0) - (before.get(i.code)?.uses ?? 0); if (delta > 0 && (!best || delta > best.delta)) best = { code: i.code, inviter: i.inviter, delta }; }
  if (best) return { code: best.code, inviter: best.inviter };
  const gone = [...before].filter(([code]) => !after.some((a) => a.code === code));
  return gone.length === 1 ? { code: gone[0][0], inviter: gone[0][1].inviter } : null;
}

/** Insert with an insertion-order cap so a record can never grow without bound. Re-inserting moves a key to the newest position. */
export function boundedSet<T>(rec: Record<string, T>, key: string, val: T, max: number) {
  delete rec[key]; rec[key] = val;
  const keys = Object.keys(rec); for (let i = 0; i < keys.length - max; i++) delete rec[keys[i]];
}
export function bump(stats: Record<string, Stat>, id: string, f: keyof Stat, max = 500) {
  const s = stats[id] ?? { j: 0, l: 0, f: 0, r: 0 }; s[f]++; stats[id] = s;
  const ids = Object.keys(stats); if (ids.length > max) { ids.sort((a, b) => stats[a].j - stats[b].j); for (const k of ids.slice(0, ids.length - max)) delete stats[k]; }
}
export const active = (s: Stat) => Math.max(0, s.j - s.l);
```

### `bot/src/modules/joingate/index.ts`

```ts
import type { Handler } from '../../core/types.ts';
import { recover } from '../security/lockdown.ts';
import { raidCfg, saveRaid } from '../security/raid.ts';
import { panel, rows, STATUS } from '../../ui/componentsV2.ts';

const card = (r: ReturnType<typeof raidCfg>) => panel({ title: 'Join gate', badge: r.active ? STATUS.lock : r.on ? STATUS.on : STATUS.off, accent: r.active ? 0xed4245 : r.on ? 0x57f287 : 0x747f8d, icon: 'radar', ephemeral: true,
  body: [rows([['Account age gate', r.ageGate ? `accounts under **${r.minAgeDays}** days → ${r.action}` : 'off'], ['Raid trigger', `${r.joins} joins in ${r.windowSec}s → auto-lockdown ${r.autoLock ? 'on' : 'off'}`], ['Risk score threshold', r.scoreAt], ['Lockdown', r.active ? 'ACTIVE' : 'no']]), '> Change what happens to flagged accounts with `/antiraid config action:flag|quarantine|kick`.'] });

/** Friendly front-end over the existing anti-raid engine (same config, same hooks: nothing runs twice). */
export const H: Record<string, Handler> = {
  async 'joingate.enable'(c) { const r = raidCfg(c.store, c.guild.id), on = c.a.enabled === undefined ? true : !!c.a.enabled; r.on = on; r.ageGate = on; saveRaid(c.store, c.guild.id, r); return card(r); },
  async 'joingate.min-age'(c) {
    const days = Math.floor(Number(c.a.days)); if (!Number.isFinite(days) || days < 0 || days > 365) return '⛔ days must be 0-365.';
    const r = raidCfg(c.store, c.guild.id); r.minAgeDays = days; saveRaid(c.store, c.guild.id, r); return card(r);
  },
  async 'joingate.raid-threshold'(c) {
    const joins = Math.floor(Number(c.a.joins)), secs = Math.floor(Number(c.a.seconds));
    if (!(joins >= 2 && joins <= 100) || !(secs >= 1 && secs <= 300)) return '⛔ joins must be 2-100 and seconds 1-300.';
    const r = raidCfg(c.store, c.guild.id); r.joins = joins; r.windowSec = secs; saveRaid(c.store, c.guild.id, r); return card(r);
  },
  async 'joingate.unlock'(c) {
    const r = raidCfg(c.store, c.guild.id); r.active = false; saveRaid(c.store, c.guild.id, r);
    const l = await recover(c, c.guild, c.actor.id); return l.ok ? '✅ Unlocked: channels restored, invites resumed, raid mode off.' : `✅ Raid mode off. ${l.why}`;
  },
  async 'joingate.status'(c) { return card(raidCfg(c.store, c.guild.id)); },
};
```

### `bot/src/modules/reactionrole/index.ts`

```ts
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags } from 'discord.js';
import { gate, refuse } from '../../core/guard.ts';
import { checkRole, isDangerous } from '../../core/hierarchy.ts';
import type { Handler, Module } from '../../core/types.ts';
import { parseAccentColor, validateImageUrl } from '../giveaways/index.ts';

export const MAX_BUTTONS = 5;
const STYLES: Record<string, ButtonStyle> = { primary: ButtonStyle.Primary, secondary: ButtonStyle.Secondary, success: ButtonStyle.Success, danger: ButtonStyle.Danger };
const rrKey = (gid: string, mid: string) => `${gid}:${mid}`;
export const roleIdsIn = (s: string) => [...new Set([...s.matchAll(/<@&(\d+)>/g)].map((m) => m[1]))];
/** Pure: can another role button be added to a message that already has `existing`? */
export function canAdd(existing: string[], roleId: string): string | null {
  if (existing.includes(roleId)) return 'That role already has a button on this message.';
  return existing.length >= MAX_BUTTONS ? `A message holds at most ${MAX_BUTTONS} role buttons.` : null;
}
const mk = (roleId: string, label: string, style: ButtonStyle, emoji?: string) => { const b = new ButtonBuilder().setCustomId(`reactionrole:t:${roleId}`).setLabel(label.slice(0, 80)).setStyle(style); if (emoji) b.setEmoji(emoji); return b; };
const safeRole = (c: any, role: any) => checkRole(c.guild, c.actor, role) ?? (isDangerous(role) ? `${role.name} has dangerous permissions; it cannot be given by a button.` : null);

async function botMessage(c: any, id: unknown, ch: any) {
  const m = await ch?.messages?.fetch(String(id)).catch(() => null);
  if (!m) return { err: 'Message not found in that channel. Use `channel:` if it is elsewhere.' } as const;
  if (m.author.id !== c.client.user?.id) return { err: 'I can only add buttons to messages I sent (make one with `/embed create`).' } as const;
  if (m.flags.has(MessageFlags.IsComponentsV2)) return { err: 'That message uses the newer card layout; use `/embed create` for a message that supports buttons.' } as const;
  const comps: any[] = m.components, buttons: any[] = comps.flatMap((r) => r.components ?? []);
  if (comps.length > 1 || buttons.some((b) => !String(b.customId ?? '').startsWith('reactionrole:t:'))) return { err: 'That message already has other buttons.' } as const;
  return { m, buttons } as const;
}

export const H: Record<string, Handler> = {
  async 'embed.create'(c) {
    const ch: any = c.a.channel ?? c.channel; if (!ch?.isSendable?.() || !ch.guild) return '⛔ Pick a text channel I can send in.';
    const e = new EmbedBuilder().setTitle(String(c.a.title).slice(0, 256)).setDescription(String(c.a.description).slice(0, 4000));
    const color = c.a.color ? parseAccentColor(c.a.color) : undefined; if (c.a.color && color === undefined) return '⛔ Invalid color. Use hex like `#5865f2` or a name like `gold`.';
    e.setColor(color ?? 0x5865f2);
    for (const [k, set] of [['image', 'setImage'], ['thumbnail', 'setThumbnail']] as const) if (c.a[k]) { const u = validateImageUrl(c.a[k]); if (!u) return `⛔ \`${k}\` must be a direct https:// image URL.`; (e as any)[set](u); }
    if (c.a.footer) e.setFooter({ text: String(c.a.footer).slice(0, 2048) });
    const m = await ch.send({ embeds: [e], allowedMentions: { parse: [] } });
    return { content: `✅ Embed posted: ${m.url}\nAdd role buttons with \`/reactionrole add message_id:${m.id}\`.`, flags: MessageFlags.Ephemeral };
  },
  async 'reactionrole.add'(c) {
    const ch: any = c.a.channel ?? c.channel, role = c.a.role, bad = safeRole(c, role); if (bad) return `⛔ ${bad}`;
    const r = await botMessage(c, c.a.message_id, ch); if ('err' in r) return `⛔ ${r.err}`;
    const ids = r.buttons.map((b) => String(b.customId).slice('reactionrole:t:'.length)), why = canAdd(ids, role.id); if (why) return `⛔ ${why}`;
    const style = STYLES[String(c.a.style ?? 'secondary').toLowerCase()]; if (style === undefined) return '⛔ style: primary | secondary | success | danger';
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(...r.buttons.map((b) => ButtonBuilder.from(b)), mk(role.id, String(c.a.label ?? role.name), style, c.a.emoji ? String(c.a.emoji) : undefined));
    await r.m.edit({ components: [row] }).catch((e: Error) => { throw new Error(`Could not edit the message: ${e.message}`); });
    c.store.set('rr', rrKey(c.guild.id, r.m.id), [...ids, role.id]); return `✅ Added a **${role.name}** button (${ids.length + 1}/${MAX_BUTTONS}).`;
  },
  async 'reactionrole.remove'(c) {
    const ch: any = c.a.channel ?? c.channel, r = await botMessage(c, c.a.message_id, ch); if ('err' in r) return `⛔ ${r.err}`;
    const left = r.buttons.filter((b) => b.customId !== `reactionrole:t:${c.a.role.id}`); if (left.length === r.buttons.length) return 'That message has no button for that role.';
    await r.m.edit({ components: left.length ? [new ActionRowBuilder<ButtonBuilder>().addComponents(...left.map((b) => ButtonBuilder.from(b)))] : [] });
    left.length ? c.store.set('rr', rrKey(c.guild.id, r.m.id), left.map((b) => String(b.customId).slice('reactionrole:t:'.length))) : c.store.del('rr', rrKey(c.guild.id, r.m.id)); return '🗑️ Button removed.';
  },
  async 'reactionrole.panel'(c) {
    const ch: any = c.a.channel ?? c.channel; if (!ch?.isSendable?.() || !ch.guild) return '⛔ Pick a text channel I can send in.';
    const ids = roleIdsIn(String(c.a.roles)).slice(0, MAX_BUTTONS); if (!ids.length) return '⛔ Mention up to 5 roles, e.g. `@Red @Blue`.';
    const roles = ids.map((id) => c.guild.roles.cache.get(id)); if (roles.some((r) => !r)) return '⛔ One of those roles was not found.';
    for (const r of roles) { const bad = safeRole(c, r); if (bad) return `⛔ ${r!.name}: ${bad}`; }
    const color = c.a.color ? parseAccentColor(c.a.color) : undefined; if (c.a.color && color === undefined) return '⛔ Invalid color.';
    const e = new EmbedBuilder().setTitle(String(c.a.title).slice(0, 256)).setDescription(String(c.a.description ?? 'Press a button to get or remove a role.').slice(0, 2000)).setColor(color ?? 0x5865f2);
    const m = await ch.send({ embeds: [e], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(roles.map((r) => mk(r!.id, r!.name, ButtonStyle.Secondary)))], allowedMentions: { parse: [] } });
    c.store.set('rr', rrKey(c.guild.id, m.id), ids); return { content: `✅ Role panel posted: ${m.url}`, flags: MessageFlags.Ephemeral };
  },
};

export const component: Module['component'] = async (i, d) => {
  const why = gate(d, i, { feature: 'reactionrole.toggle', module: 'reactionrole', ms: 1000 }); if (why) return void refuse(i, why);
  const roleId = i.customId.split(':')[2], allowed: string[] = d.store.get('rr', rrKey(i.guildId, i.message.id)) ?? [];
  if (!allowed.includes(roleId)) return void refuse(i, 'This role button is no longer active.');
  const role = i.guild.roles.cache.get(roleId); if (!role) return void refuse(i, 'That role no longer exists.');
  if (isDangerous(role) || role.managed || i.guild.members.me.roles.highest.position <= role.position) return void refuse(i, 'I cannot give that role. Ask staff to check my role order.');
  const has = i.member.roles.cache.has(roleId);
  await (has ? i.member.roles.remove(roleId, 'role button') : i.member.roles.add(roleId, 'role button')).catch(() => null);
  return void i.reply({ content: has ? `➖ Removed **${role.name}**.` : `✅ You now have **${role.name}**.`, flags: MessageFlags.Ephemeral });
};
```

### `bot/src/modules/security/shield.ts`

```ts
import type { Guild, GuildMember } from 'discord.js';
import type { Lite } from '../../core/types.ts';
import type { Store } from '../../storage/store.ts';
import { staffTier } from '../staff/tiers.ts';
import { cfgOf, isWhitelisted } from './engine.ts';
import { quarantine } from './index.ts';

/** Shared by honeypot, anti-scam and the webhook/bot firewall. */
export type Action = 'ban' | 'kick' | 'quarantine';
export const ACTIONS: Action[] = ['ban', 'kick', 'quarantine'];
export const isAction = (a: unknown): a is Action => ACTIONS.includes(a as Action);

/** Never punished: the server owner, this bot, anti-nuke-whitelisted members, and staff up to `maxTier` (default Extra Mod). */
export function isExempt(store: Store, g: Guild, m: GuildMember, maxTier = 3): boolean {
  if (m.id === g.ownerId || m.id === g.client.user?.id) return true;
  return isWhitelisted(cfgOf(store, g.id), m.id, [...m.roles.cache.keys()]) || staffTier(store, g, m) <= maxTier;
}

/** Punish without ever acting above the bot's own role. Returns a short outcome for the alert text. */
export async function applyAction(d: Lite, g: Guild, m: GuildMember, action: Action, why: string): Promise<string> {
  if (action === 'ban') { if (!m.bannable) return 'not banned (above my role or missing Ban Members)'; await m.ban({ reason: why, deleteMessageSeconds: 3600 }).catch(() => {}); return 'banned (last hour of messages removed)'; }
  if (action === 'kick') { if (!m.kickable) return 'not kicked (above my role or missing Kick Members)'; await m.kick(why).catch(() => {}); return 'kicked'; }
  const e = await quarantine(d, g, m, why);
  return e ? `quarantine failed (${e})` : 'quarantined';
}
```

### `bot/src/modules/sticky/index.ts`

```ts
import { EmbedBuilder, PermissionFlagsBits as P } from 'discord.js';
import type { Deps, Handler, Module } from '../../core/types.ts';
import { panel, rows, STATUS } from '../../ui/componentsV2.ts';

export const STICKY_FOOTER = '📌 Sticky message';
export const MAX_STICKY = 5, REPOST_DELAY_MS = 6000;
interface Sticky { text: string; title?: string }
export interface AutoSlow { on: boolean; threshold: number }
const stickyKey = (gid: string, ch: string) => `${gid}:${ch}`;
const slowCfg = (s: any, gid: string): AutoSlow => ({ on: false, threshold: 15, ...(s.get('cfg:autoslow', gid) ?? {}) });

// Memory only (bounded by channels that are active right now): no database writes for chat activity.
const timers = new Map<string, NodeJS.Timeout>(), lastId = new Map<string, string>();
export interface Win { t: number[]; applied: number; lastHigh: number }
const wins = new Map<string, Win>();
/** Slowmode seconds for `count` messages in the last 10 s (0 = chat is calm). */
export const slowLevel = (count: number, threshold: number) => (count <= threshold ? 0 : count > threshold * 3 ? 30 : count > threshold * 2 ? 15 : 5);
/** Reset only after a full minute without a spike, and only if we set the slowmode ourselves. */
export const shouldReset = (w: Win, now: number) => w.applied > 0 && now - w.lastHigh >= 60_000;

async function repost(d: Pick<Deps, 'client' | 'store'>, ch: any) {
  const s = d.store.get<Sticky>('sticky', stickyKey(ch.guildId, ch.id)); if (!s || !ch.isSendable?.()) return;
  const prev = lastId.get(ch.id);
  if (prev) await ch.messages.delete(prev).catch(() => {});
  else for (const m of (await ch.messages.fetch({ limit: 15 }).catch(() => null))?.values() ?? []) if (m.author.id === d.client.user?.id && m.embeds[0]?.footer?.text === STICKY_FOOTER) await m.delete().catch(() => {});
  const sent = await ch.send({ embeds: [new EmbedBuilder().setTitle(s.title ?? '📌 Pinned').setDescription(s.text).setColor(0x5865f2).setFooter({ text: STICKY_FOOTER })], allowedMentions: { parse: [] } }).catch(() => null);
  if (sent) lastId.set(ch.id, sent.id);
}

export const H: Record<string, Handler> = {
  async 'sticky.set'(c) {
    const ch: any = c.a.channel ?? c.channel; if (!ch?.isSendable?.() || !ch.guild) return '⛔ Pick a text channel I can send in.';
    const count = c.store.entries('sticky', `${c.guild.id}:`).length, key = stickyKey(c.guild.id, ch.id);
    if (!c.store.get('sticky', key) && count >= MAX_STICKY) return `⛔ Limit of ${MAX_STICKY} sticky messages per server.`;
    const text = String(c.a.message).trim().slice(0, 1500); if (!text) return '⛔ The message is empty.';
    c.store.set('sticky', key, { text, title: c.a.title ? String(c.a.title).slice(0, 100) : undefined } as Sticky);
    lastId.delete(ch.id); await repost(c, ch); return `📌 Sticky message set in ${ch}. It moves to the bottom after new messages.`;
  },
  async 'sticky.remove'(c) {
    const ch: any = c.a.channel ?? c.channel, key = stickyKey(c.guild.id, ch.id); if (!c.store.get('sticky', key)) return 'No sticky message in that channel.';
    c.store.del('sticky', key); clearTimeout(timers.get(ch.id)); timers.delete(ch.id);
    const prev = lastId.get(ch.id); lastId.delete(ch.id); if (prev) await ch.messages.delete(prev).catch(() => {});
    else for (const m of (await ch.messages.fetch({ limit: 15 }).catch(() => null))?.values() ?? []) if (m.author.id === c.client.user?.id && m.embeds[0]?.footer?.text === STICKY_FOOTER) await m.delete().catch(() => {});
    return '🗑️ Sticky message removed.';
  },
  async 'sticky.list'(c) { return panel({ title: 'Sticky messages', accent: 0x5865f2, ephemeral: true, body: [c.store.entries<Sticky>('sticky', `${c.guild.id}:`).map(([k, s]) => `> <#${k.split(':')[1]}> — ${s.text.slice(0, 80)}`).join('\n') || '> None. Use `/sticky set`.'] }); },

  async 'autoslowmode.enable'(c) {
    const n = Math.floor(Number(c.a.msgs_per_10s)); if (!(n >= 3 && n <= 200)) return '⛔ msgs_per_10s must be 3-200.';
    if (!c.me.permissions.has(P.ManageChannels)) return '⛔ I need **Manage Channels** to change slowmode.';
    c.store.set('cfg:autoslow', c.guild.id, { on: true, threshold: n } as AutoSlow);
    return panel({ title: 'Auto-slowmode', badge: STATUS.on, accent: 0x57f287, ephemeral: true, body: [rows([['Trigger', `more than ${n} messages in 10 s in one channel`], ['Slowmode', `5 s → 15 s → 30 s as the spike grows`], ['Reset', 'after 60 s of calm (only slowmodes I set)']])] });
  },
  async 'autoslowmode.disable'(c) {
    c.store.set('cfg:autoslow', c.guild.id, { on: false, threshold: slowCfg(c.store, c.guild.id).threshold } as AutoSlow);
    for (const [id, w] of wins) { const ch: any = c.client.channels.cache.get(id); if (ch?.guildId === c.guild.id && w.applied && ch.rateLimitPerUser === w.applied) await ch.setRateLimitPerUser(0, 'auto-slowmode disabled').catch(() => {}); if (ch?.guildId === c.guild.id) wins.delete(id); }
    return '⚫ Auto-slowmode disabled and any slowmode I set was cleared.';
  },
};

function track(d: Deps, m: any) {
  const cfg = slowCfg(d.store, m.guildId); if (!cfg.on) return;
  const now = Date.now(), w = wins.get(m.channelId) ?? { t: [], applied: 0, lastHigh: 0 };
  w.t.push(now); while (w.t.length && w.t[0] < now - 10_000) w.t.shift(); if (w.t.length > 500) w.t.splice(0, w.t.length - 500);
  wins.set(m.channelId, w);
  const level = slowLevel(w.t.length, cfg.threshold); if (!level) return;
  w.lastHigh = now;
  const ch = m.channel; if (level <= w.applied || !ch.setRateLimitPerUser || (w.applied === 0 && ch.rateLimitPerUser > 0)) return; // never override a slowmode a human set
  if (!m.guild.members.me?.permissions.has(P.ManageChannels)) return;
  w.applied = level; void ch.setRateLimitPerUser(level, 'auto-slowmode: chat spike').catch(() => {});
}

export const hook: Module['hook'] = (d) => {
  d.client.on('messageCreate', (m) => {
    if (!m.inGuild()) return;
    if (!m.author.bot) track(d, m);
    if (m.author.id === d.client.user?.id || !d.store.get('sticky', stickyKey(m.guildId, m.channelId)) || timers.has(m.channelId)) return;
    const t = setTimeout(() => { timers.delete(m.channelId); void repost(d, m.channel); }, REPOST_DELAY_MS); t.unref(); timers.set(m.channelId, t);
  });
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [id, w] of wins) {
      if (shouldReset(w, now)) { const ch: any = d.client.channels.cache.get(id); if (ch && ch.rateLimitPerUser === w.applied) void ch.setRateLimitPerUser(0, 'auto-slowmode: chat calmed').catch(() => {}); wins.delete(id); }
      else if (!w.applied && (!w.t.length || w.t[w.t.length - 1] < now - 30_000)) wins.delete(id);
    }
  }, 15_000); sweep.unref();
};
```

### `bot/tests/modules10.test.ts`

```ts
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { domainToASCII } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Limiter } from '../src/core/limiter.ts';
import { attachmentFlag, hostsOf, lookalike, normalizeDomain, scamReason } from '../src/modules/antiscam/scan.ts';
import { DAY, runCleanup, total } from '../src/modules/cleanup/index.ts';
import { BOT_MODES, H as firewallH } from '../src/modules/firewall/index.ts';
import { hook as honeypotHook } from '../src/modules/honeypot/index.ts';
import { PSEUDO, active, boundedSet, bump, diffInvites } from '../src/modules/invites/track.ts';
import { H as joingateH } from '../src/modules/joingate/index.ts';
import { MAX_BUTTONS, canAdd, roleIdsIn } from '../src/modules/reactionrole/index.ts';
import { raidCfg } from '../src/modules/security/raid.ts';
import { shouldReset, slowLevel } from '../src/modules/sticky/index.ts';
import { formatTranscriptHtml } from '../src/modules/tickets/config.ts';
import { catalog } from '../src/registry/defs.ts';
import { Store } from '../src/storage/store.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const base = (root: string, name: string) => catalog.base(root, name)!;

test('anti-scam: dangerous attachments, including disguised ones', () => {
  for (const n of ['setup.exe', 'RUN.SCR', 'a.bat', 'x.vbs', 'inst.msi', 'go.ps1']) assert.match(attachmentFlag(n)!, /dangerous file type/, n);
  assert.equal(attachmentFlag('invoice.pdf.exe'), 'disguised executable (.pdf.exe)');
  for (const n of ['photo.png', 'notes.txt', 'archive.zip', 'README', 'a.pdf']) assert.equal(attachmentFlag(n), null, n);
});
test('anti-scam: phishing and lookalike domains are caught, real sites are not', () => {
  for (const h of ['dlscord.com', 'discorcl.gift', 'steamcommunnity.com', 'discord-nitro.xyz', 'discord.com.evil.ru', domainToASCII('dіscord.com'), 'dіscord.com', 'discord.gift.ru']) assert.ok(lookalike(h), h); // "dіscord" uses a Cyrillic і
  for (const h of ['discord.com', 'cdn.discordapp.com', 'support.discord.com', 'discord.gg', 'github.com', 'discord.js.org', 'team.com', 'example.com', 'steamcommunity.com']) assert.equal(lookalike(h), null, h);
  assert.equal(lookalike('dlscord.com', ['dlscord.com']), null, 'server whitelist wins');
});
test('anti-scam: message scanning', () => {
  assert.deepEqual(hostsOf('see https://dlscord.com/gift and www.evil.ru.'), ['dlscord.com', 'evil.ru']);
  assert.match(scamReason('hey https://dlscord.com/free')!, /lookalike of discord/);
  assert.equal(scamReason('free nitro here https://example.com/claim'), 'free-Nitro style scam message');
  assert.match(scamReason('https://discord.com@evil.ru/login')!, /user@host/);
  assert.equal(scamReason('docs: https://discord.js.org/docs and https://github.com/discordjs/discord.js'), null);
  assert.equal(scamReason('free nitro is a scam, do not click anything'), null, 'the phrase alone (no link) is not blocked');
  assert.equal(normalizeDomain('https://Example.COM/path'), 'example.com'); assert.equal(normalizeDomain('1.2.3.4'), null); assert.equal(normalizeDomain('nodot'), null);
});

test('invites: attribution, vanity fallbacks and bounded memory', () => {
  const before = new Map([['abc', { uses: 3, inviter: 'u1' }], ['def', { uses: 0, inviter: 'u2' }]]);
  assert.deepEqual(diffInvites(before, [{ code: 'abc', uses: 4, inviter: 'u1' }, { code: 'def', uses: 0, inviter: 'u2' }]), { code: 'abc', inviter: 'u1' });
  assert.deepEqual(diffInvites(before, [{ code: 'abc', uses: 3, inviter: 'u1' }]), { code: 'def', inviter: 'u2' }, 'a single-use invite that disappeared was the one used');
  assert.deepEqual(diffInvites(new Map(), [{ code: 'new', uses: 1, inviter: 'u3' }]), { code: 'new', inviter: 'u3' });
  assert.equal(diffInvites(before, [{ code: 'abc', uses: 3, inviter: 'u1' }, { code: 'def', uses: 0, inviter: 'u2' }]), null);
  const rec: Record<string, string> = {}; for (let i = 0; i < 1010; i++) boundedSet(rec, `1${String(i).padStart(18, '0')}`, 'x', 1000);
  assert.equal(Object.keys(rec).length, 1000); assert.ok(!('1000000000000000000' in rec));
  const st: Record<string, { j: number; l: number; f: number; r: number }> = {}; bump(st, 'a', 'j'); bump(st, 'a', 'j'); bump(st, 'a', 'l'); assert.equal(active(st.a), 1);
  for (let i = 0; i < 520; i++) bump(st, `u${i}`, 'j', 500); assert.ok(Object.keys(st).length <= 500); assert.equal(PSEUDO.vanity, '~v');
});
test('auto-slowmode levels and calm-down rule', () => {
  assert.deepEqual([10, 15, 16, 31, 46, 200].map((n) => slowLevel(n, 15)), [0, 0, 5, 15, 30, 30]);
  assert.equal(shouldReset({ t: [], applied: 5, lastHigh: 0 }, 59_999), false); assert.equal(shouldReset({ t: [], applied: 5, lastHigh: 0 }, 60_000), true); assert.equal(shouldReset({ t: [], applied: 0, lastHigh: 0 }, 1e9), false, 'never resets a slowmode a human set');
});
test('role buttons: max 5 per message, no duplicates', () => {
  assert.equal(canAdd(['1', '2'], '3'), null); assert.match(canAdd(['1'], '1')!, /already/); assert.match(canAdd(['1', '2', '3', '4', '5'], '6')!, /at most 5/); assert.equal(MAX_BUTTONS, 5);
  assert.deepEqual(roleIdsIn('<@&111> hi <@&222> <@&111>'), ['111', '222']);
});
test('HTML transcript escapes everything and only links http(s)', () => {
  const h = formatTranscriptHtml(['T <1>'], [{ ts: 't', author: '<b>x</b>#1', content: '<script>alert(1)</script>', attachments: ['https://cdn/x.png', 'javascript:alert(1)'] }]);
  assert.ok(!h.includes('<script>') && !h.includes('<b>x</b>')); assert.match(h, /&lt;script&gt;/); assert.match(h, /<a href="https:\/\/cdn\/x\.png"/); assert.ok(!h.includes('href="javascript'));
});

test('cleanup prunes only what is stale; dry run changes nothing; guilds that left are purged after 14 days', () => {
  const s = new Store(null), now = 100 * DAY, client: any = { guilds: { cache: new Map([['g1', { channels: { cache: new Map([['ch1', {}]]) } }]]) } };
  s.set('giveaway', 'old', { gid: 'g1', ended: true, end: now - 15 * DAY }); s.set('giveaway', 'recent', { gid: 'g1', ended: true, end: now - 2 * DAY }); s.set('giveaway', 'live', { gid: 'g1', ended: false, end: now + DAY });
  s.set('ticket', 'ch1', { gid: 'g1' }); s.set('ticket', 'ghost', { gid: 'g1' }); s.set('ticket', 'other', { gid: 'notcached' });
  s.set('vchal', 'a', { exp: now - 1 }); s.set('vchal', 'b', { exp: now + 1000 });
  s.set('guildGone', 'g9', now - 15 * DAY); s.set('guildGone', 'g8', now - 2 * DAY); s.set('guildGone', 'g1', now - 20 * DAY);
  s.set('cfg:cfg', 'g9', { x: 1 }); s.set('warns', 'g9:u1', []); s.set('jobs', 'j1', { guildId: 'g9' }); s.set('giveaway', 'g9gw', { gid: 'g9', ended: false }); s.set('cfg:cfg', 'g8', { keep: 1 }); s.set('cfg:cfg', 'g1', { keep: 1 });
  const dry = runCleanup({ client, store: s }, now, true);
  assert.deepEqual(dry, { giveaways: 1, tickets: 1, expired: 1, goneGuilds: 1, goneRecords: 4 }); assert.equal(s.entries('giveaway').length, 4, 'dry run deleted nothing');
  const real = runCleanup({ client, store: s }, now); assert.deepEqual(real, dry); assert.equal(total(real), 7);
  assert.deepEqual(s.entries('giveaway').map(([k]) => k).sort(), ['live', 'recent']); assert.deepEqual(s.entries('ticket').map(([k]) => k).sort(), ['ch1', 'other']);
  assert.deepEqual(s.entries('vchal').map(([k]) => k), ['b']); assert.equal(s.get('cfg:cfg', 'g9'), undefined); assert.ok(s.get('cfg:cfg', 'g8') && s.get('cfg:cfg', 'g1'));
  assert.deepEqual(s.entries('guildGone').map(([k]) => k), ['g8'], 'g9 purged, g1 came back, g8 still inside the 14-day window');
  assert.equal(total(runCleanup({ client, store: s }, now)), 0, 'idempotent');
});
test('store reports its backend and size for /botstats', () => {
  const m = new Store(null); assert.equal(m.backend, 'memory'); m.set('a', 'b', { x: 1 }); assert.deepEqual(m.names(), ['a']); assert.equal(m.approxBytes(), Buffer.byteLength('{"a":{"b":{"x":1}}}'));
  assert.equal(new Store(join(mkdtempSync(join(tmpdir(), 'ec-')), 'e.json')).backend, 'local');
});

const guildFor = (client: any, store: Store) => ({ id: 'g1', ownerId: 'owner', client, members: { me: { permissions: { has: () => true }, roles: { highest: { position: 9 } } }, fetch: async () => null }, channels: { cache: new Map() } });
const memberFor = (over: any = {}) => { const calls: string[] = []; return { calls, m: { id: 'u2', roles: { cache: new Map(), highest: { position: 1 } }, user: { bot: false, tag: 'x#1' }, permissions: { has: () => false }, bannable: true, kickable: true, moderatable: true, ban: async (o: any) => void calls.push(`ban:${o.deleteMessageSeconds}`), kick: async () => void calls.push('kick'), timeout: async (ms: number) => void calls.push(`timeout:${ms}`), ...over } }; };
test('honeypot: deletes and punishes non-staff, ignores staff and other channels', async () => {
  const client: any = Object.assign(new EventEmitter(), { user: { id: 'bot' } }), store = new Store(null); store.set('cfg:honeypot', 'g1', { on: true, channel: 'trap', action: 'ban' });
  honeypotHook!({ client, store, limiter: new Limiter() } as any);
  const g: any = guildFor(client, store), run = async (member: any, channelId = 'trap') => { const deleted: string[] = []; client.emit('messageCreate', { inGuild: () => true, author: { id: member.id, bot: false }, guildId: 'g1', channelId, member, guild: g, delete: async () => void deleted.push('x') }); await sleep(30); return deleted.length; };
  const a = memberFor(); assert.equal(await run(a.m), 1); assert.deepEqual(a.calls, ['ban:3600']);
  const dup = await run(a.m); assert.equal(dup, 1); assert.deepEqual(a.calls, ['ban:3600'], 'a spray is punished once but every message is deleted');
  const other = memberFor({ id: 'u3' }); assert.equal(await run(other.m, 'general'), 0); assert.deepEqual(other.calls, []);
  store.set('cfg:staff', 'g1', { '1': { u: [], r: [] }, '2': { u: [], r: [] }, '3': { u: ['u4'], r: [] } }); const staff = memberFor({ id: 'u4' }); assert.equal(await run(staff.m), 0); assert.deepEqual(staff.calls, []);
  store.set('cfg:honeypot', 'g1', { on: true, channel: 'trap', action: 'kick' }); const k = memberFor({ id: 'u5' }); await run(k.m); assert.deepEqual(k.calls, ['kick']);
  const hi = memberFor({ id: 'u6', bannable: false }); store.set('cfg:honeypot', 'g1', { on: true, channel: 'trap', action: 'ban' }); await run(hi.m); assert.deepEqual(hi.calls, [], 'never acts above the bot role');
});
test('join gate: friendly commands drive the existing anti-raid config', async () => {
  const store = new Store(null), c = (a: any): any => ({ store, guild: { id: 'g1' }, actor: { id: 'u' }, a, client: {}, me: {} });
  await joingateH['joingate.enable'](c({})); assert.deepEqual([raidCfg(store, 'g1').on, raidCfg(store, 'g1').ageGate], [true, true]);
  await joingateH['joingate.min-age'](c({ days: 3 })); assert.equal(raidCfg(store, 'g1').minAgeDays, 3); assert.match(String(await joingateH['joingate.min-age'](c({ days: 999 }))), /0-365/);
  await joingateH['joingate.raid-threshold'](c({ joins: 12, seconds: 20 })); assert.deepEqual([raidCfg(store, 'g1').joins, raidCfg(store, 'g1').windowSec], [12, 20]); assert.match(String(await joingateH['joingate.raid-threshold'](c({ joins: 1, seconds: 5 }))), /2-100/);
  store.set('cfg:antiraid', 'g1', { ...raidCfg(store, 'g1'), active: true }); assert.match(String(await joingateH['joingate.unlock'](c({}))), /Raid mode off|Unlocked/); assert.equal(raidCfg(store, 'g1').active, false);
  await joingateH['joingate.enable'](c({ enabled: false })); assert.equal(raidCfg(store, 'g1').ageGate, false);
});
test('bot guard validates its mode and prerequisites', async () => {
  const store = new Store(null), c = (a: any, perms = true): any => ({ store, guild: { id: 'g1' }, a, me: { permissions: { has: () => perms } } });
  assert.deepEqual(BOT_MODES, ['allow', 'quarantine', 'ban']); assert.match(String(await firewallH['botguard.botguard'](c({ mode: 'nuke' }))), /mode:/);
  assert.match(String(await firewallH['botguard.botguard'](c({ mode: 'quarantine' }))), /quarantine role/); assert.match(String(await firewallH['botguard.botguard'](c({ mode: 'ban' }, false))), /View Audit Log/);
  await firewallH['botguard.botguard'](c({ mode: 'ban' })); assert.equal(store.get<any>('cfg:firewall', 'g1').bot, 'ban');
});

test('all new commands are registered with the right permission model', () => {
  const t1 = [['honeypot', 'setup'], ['honeypot', 'action'], ['honeypot', 'disable'], ['joingate', 'enable'], ['joingate', 'min-age'], ['joingate', 'raid-threshold'], ['joingate', 'unlock'], ['antiscam', 'enable'], ['antiscam', 'toggle-executables'], ['antiscam', 'whitelist-domain'], ['webhookguard', 'enable'], ['botguard', 'botguard'], ['cleanup-stale', 'cleanup-stale'], ['unquarantine', 'unquarantine']];
  for (const [r, n] of t1) assert.equal(base(r, n).tier, 1, `${r} ${n} needs Extra Owner or above`);
  assert.equal(base('antinuke', 'restore-snapshot').tier, 0); assert.equal(base('quarantine', 'quarantine').grant, 2);
  for (const [r, n] of [['sticky', 'set'], ['autoslowmode', 'enable'], ['embed', 'create'], ['invites', 'invites'], ['invite-leaderboard', 'invite-leaderboard'], ['invitelog', 'invitelog'], ['reactionrole', 'add'], ['reactionrole', 'panel'], ['botstats', 'botstats']]) assert.ok(base(r, n), `${r} ${n}`);
  assert.equal(base('embed', 'save')?.module, 'economy', 'existing embed commands are untouched'); assert.equal(base('embed', 'create').module, 'reactionrole');
  assert.ok(base('ticket', 'setup').opts.some((o) => o.n === 'transcript_format'));
});
```

## Edited files

### `bot/src/core/commands.ts`

```diff
@@ -5,4 +5,19 @@ import type { Base, OptSpec } from '../registry/catalog.ts';
 const TYPE: Record<OptSpec['t'], number> = { s: T.String, i: T.Integer, n: T.Number, b: T.Boolean, u: T.User, r: T.Role, c: T.Channel, a: T.Attachment };
 export const ROOT_DESC: Record<string, string> = {
+  honeypot: 'Trap channel that punishes anyone who posts',
+  joingate: 'Screen new joins: account age and raid speed',
+  antiscam: 'Block scam links and dangerous attachments',
+  webhookguard: 'Delete webhooks made by untrusted members',
+  botguard: 'Handle unapproved bots (allow, quarantine, ban)',
+  quarantine: 'Quarantine a member (reversible)',
+  unquarantine: 'Release a quarantined member',
+  invites: 'See who a member invited',
+  'invite-leaderboard': 'Top inviters in this server',
+  invitelog: 'Log joins and leaves with the inviter',
+  sticky: 'Sticky messages that stay at the bottom',
+  autoslowmode: 'Automatic slowmode during chat spikes',
+  reactionrole: 'Role buttons on embeds',
+  'cleanup-stale': 'Prune stale giveaways, tickets and old data',
+  botstats: 'Servers, modules, uptime, RAM and storage',
   mod: 'Moderation actions, cases & channel locks',
   automod: 'Auto-moderation rules, strikes & filters',
```

### `bot/src/core/modules.ts`

```diff
@@ -25,8 +25,16 @@ const L: Record<string, () => Promise<Module>> = {
   extra: () => import('../modules/extra.ts'),
   quick: () => import('../modules/quick/index.ts'),
+  honeypot: () => import('../modules/honeypot/index.ts'),
+  joingate: () => import('../modules/joingate/index.ts'),
+  antiscam: () => import('../modules/antiscam/index.ts'),
+  firewall: () => import('../modules/firewall/index.ts'),
+  invites: () => import('../modules/invites/index.ts'),
+  sticky: () => import('../modules/sticky/index.ts'),
+  reactionrole: () => import('../modules/reactionrole/index.ts'),
+  cleanup: () => import('../modules/cleanup/index.ts'),
   core: () => import('../modules/core.ts'),
 };
 export const MODULE_NAMES = Object.keys(L);
 /** Modules that must subscribe to gateway events at startup. */
-export const HOOK_MODULES = ['automod', 'community', 'security', 'afk', 'economy', 'ai', 'logs', 'jail', 'prefix', 'quick'];
+export const HOOK_MODULES = ['automod', 'community', 'security', 'afk', 'economy', 'ai', 'logs', 'jail', 'prefix', 'quick', 'honeypot', 'antiscam', 'firewall', 'invites', 'sticky', 'cleanup'];
 export const loadModule = (name: string) => { const f = L[name]; if (!f) throw new Error(`unknown module ${name}`); return f(); };
```

### `bot/src/index.ts`

```diff
@@ -17,8 +17,14 @@ if (!env.token) { console.error('DISCORD_TOKEN is not set. Copy .env.example to
 const client = new Client({
   // MessageContent + GuildMembers are privileged intents: enable them in the Developer Portal.
-  intents: [G.Guilds, G.GuildMembers, G.GuildMessages, G.MessageContent, G.GuildModeration, G.GuildWebhooks, G.GuildMessageReactions, G.GuildVoiceStates],
+  intents: [G.Guilds, G.GuildMembers, G.GuildMessages, G.MessageContent, G.GuildModeration, G.GuildWebhooks, G.GuildMessageReactions, G.GuildVoiceStates, G.GuildInvites],
   partials: [Partials.Message, Partials.Reaction, Partials.Channel],
-  makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 50, PresenceManager: 0, ReactionManager: 0, GuildScheduledEventManager: 0, VoiceStateManager: 0 }),
-  sweepers: { ...Options.DefaultSweeperSettings, messages: { interval: 300, lifetime: 600 } },
+  makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 50, PresenceManager: 0, ReactionManager: 0, GuildScheduledEventManager: 0, VoiceStateManager: 0, GuildInviteManager: 0, GuildEmojiManager: 0, GuildStickerManager: 0, StageInstanceManager: 0, ThreadManager: 0, ThreadMemberManager: 0, ReactionUserManager: 0 }),
+  sweepers: {
+    ...Options.DefaultSweeperSettings,
+    messages: { interval: 300, lifetime: 600 },
+    // Hourly: forget cached users and members (never the bot or the owner). Features fetch what they need on demand.
+    users: { interval: 3600, filter: () => (u) => u.id !== u.client.user?.id },
+    guildMembers: { interval: 3600, filter: () => (m) => m.id !== m.client.user?.id && m.id !== m.guild.ownerId },
+  },
 });
 const deps: Deps = { client, store: new Store(`${env.dataDir}/eclipse.json`), limiter: new Limiter() };
```

### `bot/src/modules/giveaways/index.ts`

```diff
@@ -27,5 +27,8 @@ import { edit, panel, rows, v2 } from '../../ui/componentsV2.ts';
 import { emitLog } from '../logs/index.ts';
 import { authorize, staffTier } from '../staff/tiers.ts';
-import { fmtDur, levelOf, parseDurationMs, saveWallet, wallet } from '../util.ts';
+import { fmtDur, levelOf, parseDurationStrict, saveWallet, wallet } from '../util.ts';
+
+const MAX_GIVEAWAY_MS = 30 * 86_400_000, MIN_GIVEAWAY_MS = 10_000;
+const DURATION_HELP = 'Use a duration with a unit, e.g. `30m`, `2h`, `1d 12h` or `1w` (10 seconds to 30 days).';
 
 export interface Gw {
@@ -450,5 +453,5 @@ export function renderGiveawayPanel(
     ],
     controls,
-    footer: 'Select a giveaway above to pause, edit, end, reroll or cancel · Prefix: e.giveaway start "<prize>" <minutes>',
+    footer: 'Select a giveaway above to pause, edit, end, reroll or cancel · Prefix: e.giveaway start "<prize>" <duration>',
   });
 }
@@ -684,5 +687,5 @@ export async function editGiveaway(
   patch: {
     prize?: string;
-    addMinutes?: number;
+    addTime?: string;
     duration?: string;
     winners?: number;
@@ -711,7 +714,7 @@ export async function editGiveaway(
 
   if (patch.duration) {
-    const durMs = parseDurationMs(patch.duration, 'm');
-    if (!durMs || durMs < 10_000) return { ok: false, err: 'Duration must be at least `10s` (e.g. `15m`, `2h`, `1d`).' };
-    const capped = Math.min(30 * 86_400_000, durMs);
+    const durMs = parseDurationStrict(patch.duration);
+    if (!durMs || durMs < MIN_GIVEAWAY_MS) return { ok: false, err: `Invalid duration. ${DURATION_HELP}` };
+    const capped = Math.min(MAX_GIVEAWAY_MS, durMs);
     if (g.paused) g.remainingMs = capped;
     else {
@@ -719,6 +722,8 @@ export async function editGiveaway(
       scheduleEnd(d, id, g);
     }
-  } else if (patch.addMinutes && Number(patch.addMinutes) > 0) {
-    const extraMs = Math.min(30 * 86_400_000, Number(patch.addMinutes) * 60_000);
+  } else if (patch.addTime) {
+    const addMs = parseDurationStrict(patch.addTime);
+    if (!addMs) return { ok: false, err: `Invalid extra time. ${DURATION_HELP}` };
+    const extraMs = Math.min(MAX_GIVEAWAY_MS, addMs);
     if (g.paused) g.remainingMs = Math.min(30 * 86_400_000, (g.remainingMs ?? 60_000) + extraMs);
     else {
@@ -747,7 +752,7 @@ function isGiveawayStaff(d: Deps, i: any): boolean {
 export const H: Record<string, Handler> = {
   async 'giveaway.start'(c) {
-    const durMs = parseDurationMs(c.a.duration ?? c.a.minutes, 'm');
-    if (!durMs || durMs < 10_000) return '⚠️ Duration must be at least `10s` (e.g. `10m`, `2h`, `1d`).';
-    const cappedMs = Math.min(30 * 86_400_000, durMs);
+    const durMs = parseDurationStrict(c.a.duration);
+    if (!durMs || durMs < MIN_GIVEAWAY_MS) return `⚠️ Invalid duration. ${DURATION_HELP}`;
+    const cappedMs = Math.min(MAX_GIVEAWAY_MS, durMs);
     const targetCh: any = c.a.channel ?? c.channel;
     if (!targetCh?.isSendable?.()) return '⚠️ Cannot send messages in that giveaway channel.';
@@ -803,5 +808,5 @@ export const H: Record<string, Handler> = {
     const res = await editGiveaway(c, id, c.guild.id, {
       prize: c.a.prize,
-      addMinutes: c.a.add_minutes,
+      addTime: c.a.add_time,
       duration: c.a.duration,
       winners: c.a.winners,
@@ -908,5 +913,5 @@ export const component: Module['component'] = async (i, d) => {
         ),
         new ActionRowBuilder<TextInputBuilder>().addComponents(
-          new TextInputBuilder().setCustomId('duration').setLabel('Duration (e.g. 30m, 2h, 3d)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20).setValue('1h'),
+          new TextInputBuilder().setCustomId('duration').setLabel('Duration (e.g. 30m, 2h, 1d 12h)').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(20).setValue('1h'),
         ),
         new ActionRowBuilder<TextInputBuilder>().addComponents(
@@ -927,7 +932,7 @@ export const component: Module['component'] = async (i, d) => {
     const prize = i.fields.getTextInputValue('prize').trim().slice(0, 200);
     const durRaw = i.fields.getTextInputValue('duration').trim();
-    const durMs = parseDurationMs(durRaw, 'm');
-    if (!durMs || durMs < 10_000) return void refuse(i, '⚠️ Duration must be at least `10s` (e.g. `15m`, `2h`, `3d`).');
-    const cappedMs = Math.min(30 * 86_400_000, durMs);
+    const durMs = parseDurationStrict(durRaw);
+    if (!durMs || durMs < MIN_GIVEAWAY_MS) return void refuse(i, `⚠️ Invalid duration. ${DURATION_HELP}`);
+    const cappedMs = Math.min(MAX_GIVEAWAY_MS, durMs);
     const winners = Math.min(20, Math.max(1, Number(i.fields.getTextInputValue('winners').trim() || 1) || 1));
     const sponsor = i.fields.getTextInputValue('sponsor').trim().slice(0, 80) || undefined;
@@ -963,6 +968,5 @@ export const component: Module['component'] = async (i, d) => {
     const id = a;
     const prize = i.fields.getTextInputValue('prize').trim() || undefined;
-    const addMinRaw = i.fields.getTextInputValue('add_minutes').trim();
-    const addMinutes = addMinRaw ? Number(addMinRaw) : undefined;
+    const addTime = i.fields.getTextInputValue('add_time').trim() || undefined;
     const winnersRaw = i.fields.getTextInputValue('winners').trim();
     const winners = winnersRaw ? Number(winnersRaw) : undefined;
@@ -972,5 +976,5 @@ export const component: Module['component'] = async (i, d) => {
     const res = await editGiveaway(d, id, i.guildId!, {
       prize,
-      addMinutes: addMinutes && Number.isFinite(addMinutes) && addMinutes > 0 ? addMinutes : undefined,
+      addTime,
       winners: winners && Number.isFinite(winners) ? winners : undefined,
       sponsor,
@@ -1023,5 +1027,5 @@ export const component: Module['component'] = async (i, d) => {
           ),
           new ActionRowBuilder<TextInputBuilder>().addComponents(
-            new TextInputBuilder().setCustomId('add_minutes').setLabel('Extend Duration by Minutes (optional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(8).setPlaceholder('e.g. 30'),
+            new TextInputBuilder().setCustomId('add_time').setLabel('Extend by (optional, e.g. 30m, 2h)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(20).setPlaceholder('e.g. 2h'),
           ),
           new ActionRowBuilder<TextInputBuilder>().addComponents(
```

### `bot/src/modules/quick/aliases.ts`

```diff
@@ -1,5 +1,7 @@
 // Top-level slash names for features that already exist under a group (e.g. /mod kick). Each delegates to `to`.
-export interface Alias { root: string; name: string; desc: string; o: string; to: [string, string]; p?: string; g?: number; risk?: boolean }
+export interface Alias { root: string; name: string; desc: string; o: string; to: [string, string]; p?: string; g?: number; t?: number; risk?: boolean }
 export const ALIASES: Alias[] = [
+  { root: 'quarantine', name: 'quarantine', desc: 'Quarantine a member (reversible)', o: 'user:u!,reason:s', risk: true, g: 2, to: ['security', 'antinuke.quarantine'] },
+  { root: 'unquarantine', name: 'unquarantine', desc: 'Release a quarantined member', o: 'user:u!', risk: true, t: 1, to: ['security', 'antinuke.release'] },
   { root: 'kick', name: 'kick', desc: 'Kick a member', p: 'KickMembers', o: 'user:u!,reason:s', risk: true, g: 2, to: ['moderation', 'kick'] },
   { root: 'ban', name: 'ban', desc: 'Ban a member', p: 'BanMembers', o: 'user:u!,reason:s', risk: true, g: 2, to: ['moderation', 'ban'] },
```

### `bot/src/modules/security/index.ts`

```diff
@@ -5,4 +5,5 @@ import { DANGEROUS_PERMS, isDangerous } from '../../core/hierarchy.ts';
 import type { Deps, Handler, Lite, Module } from '../../core/types.ts';
 import { edit, panel, rows } from '../../ui/componentsV2.ts';
+import { diff, summarize } from '../backups/snapshot.ts';
 import { listSnaps, restoreMissing, takeSnapshot, cfgOf as backupCfg } from '../backups/index.ts';
 import { staffTier, type Tier } from '../staff/tiers.ts';
@@ -18,10 +19,10 @@ const logChannel = (d: Pick<Deps, 'store'>, g: Guild): any => { const id = resol
 
 /** Record an incident and post a V2 alert (with Panic / Recover buttons) to the log channel when one is configured. */
-export async function incident(d: Lite, g: Guild, guard: string, by: string, note: string) {
+export async function incident(d: Lite, g: Guild, guard: string, by: string, note: string, opts: { title?: string; label?: string } = {}) {
   const c = cfgOf(d.store, g.id); c.incidents.push({ ts: Date.now(), guard, by, note }); if (c.incidents.length > 100) c.incidents.shift(); saveSec(d.store, g.id, c);
   audit(d.store, d.client, { guildId: g.id, userId: by, feature: `incident.${guard}`, phase: 'ok', detail: note.slice(0, 300) });
   const ch = logChannel(d, g); if (!ch?.isSendable()) return;
   const row = new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId('security:panic:alert').setLabel('Panic Lockdown').setStyle(ButtonStyle.Danger), new ButtonBuilder().setCustomId('security:recover:alert').setLabel('Recover / Unlock').setStyle(ButtonStyle.Success));
-  await ch.send(panel({ title: '🚨 Security incident', badge: GUARDS[guard]?.label ?? guard, accent: 0xed4245, icon: 'shield', body: [rows([['Actor', `<@${by}>`], ['Detail', note.slice(0, 500)], ['When', `<t:${Math.floor(Date.now() / 1000)}:R>`]])], controls: [row] })).catch(() => {});
+  await ch.send(panel({ title: opts.title ?? '🚨 Security incident', badge: opts.label ?? GUARDS[guard]?.label ?? guard, accent: 0xed4245, icon: 'shield', body: [rows([['Actor', `<@${by}>`], ['Detail', note.slice(0, 500)], ['When', `<t:${Math.floor(Date.now() / 1000)}:R>`]])], controls: [row] })).catch(() => {});
 }
 
@@ -94,4 +95,13 @@ export const H: Record<string, Handler> = {
   async 'antinuke.lockdown'(c) { if (!(await c.confirm('Lock every text channel and pause invites?'))) return; const r = await lockdown(c, c.guild, c.actor.id, String(c.a.reason ?? 'manual')); return r.ok ? `🚨 Lockdown active on ${r.n} channels.` : `⚠️ ${r.why}`; },
   async 'antinuke.recover'(c) { if (!(await c.confirm('End lockdown and restore channel permissions?'))) return; const r = await recover(c, c.guild, c.actor.id); return r.ok ? '✅ Lockdown ended.' : `⚠️ ${r.why}`; },
+  async 'antinuke.restore-snapshot'(c) {
+    const latest = listSnaps(c.store, c.guild.id)[0];
+    if (!latest) return '⚠️ No snapshot yet. Create one with `/backup create` (or turn on `/backup auto`).';
+    const d = diff(latest.snap, c.guild as any);
+    if (!d.missingRoles.length && !d.missingChannels.length) return '✅ Nothing is missing compared with the latest snapshot.';
+    if (!(await c.confirm(`Recreate missing items from snapshot #${latest.id}? This only CREATES things (never deletes or edits).\n${summarize(d)}`))) return;
+    const r = await restoreMissing(c.guild, latest.snap, c.progress);
+    return `✅ Restored from snapshot #${latest.id}: **${r.roles}** roles, **${r.channels}** channels${r.failed ? `, ${r.failed} failed (check my permissions and role order)` : ''}.`;
+  },
   async 'antiraid.toggle'(c) { const r = raidCfg(c.store, c.guild.id); r.on = !!c.a.enabled; saveRaid(c.store, c.guild.id, r); return `📡 Anti-Raid ${r.on ? 'ENABLED' : 'DISABLED'}.`; },
   async 'antiraid.config'(c) {
@@ -163,11 +173,12 @@ export const hook: Module['hook'] = (d) => {
   c.on('guildMemberAdd', async (m) => {
     const g = m.guild, s = cfgOf(d.store, g.id);
-    if (m.user.bot) { if (s.on && !s.approvedBots.includes(m.id)) { await m.kick('anti-nuke: unapproved bot').catch(() => {}); await incident(d, g, 'botAdd', m.id, `unapproved bot ${m.user.tag} kicked`); void watch(d, g, 'botAdd'); } return; }
+    if (m.user.bot) { if (s.on && !s.approvedBots.includes(m.id) && !(d.store.get<any>('cfg:firewall', g.id)?.bot && d.store.get<any>('cfg:firewall', g.id).bot !== 'allow')) { await m.kick('anti-nuke: unapproved bot').catch(() => {}); await incident(d, g, 'botAdd', m.id, `unapproved bot ${m.user.tag} kicked`); void watch(d, g, 'botAdd'); } return; }
     const r = raidCfg(d.store, g.id); if (!r.on || isWhitelisted(s, m.id, [])) return;
     const arr = joins.get(g.id) ?? []; joins.set(g.id, arr);
     if (surge(arr, Date.now(), r) && !r.active) { r.active = true; r.since = Date.now(); saveRaid(d.store, g.id, r); await incident(d, g, 'raid', m.id, `join surge: ≥${r.joins} joins in ${r.windowSec}s`); if (r.autoLock) await lockdown(d, g, d.client.user!.id, 'raid surge'); }
-    const { score, reasons } = scoreJoin({ ageDays: (Date.now() - m.user.createdTimestamp) / 86_400_000, defaultAvatar: m.user.avatar === null, badges: m.user.flags?.toArray().length ?? 0, username: m.user.username, duringRaid: r.active }, r);
-    if (score < r.scoreAt) return;
-    let note = `risk ${score} (${reasons.join(', ')})`;
+    const ageDays = (Date.now() - m.user.createdTimestamp) / 86_400_000, young = !!r.ageGate && r.minAgeDays > 0 && ageDays < r.minAgeDays;
+    const { score, reasons } = scoreJoin({ ageDays, defaultAvatar: m.user.avatar === null, badges: m.user.flags?.toArray().length ?? 0, username: m.user.username, duringRaid: r.active }, r);
+    if (score < r.scoreAt && !young) return;
+    let note = `risk ${score} (${[...reasons, ...(young ? [`under the ${r.minAgeDays}-day age gate`] : [])].join(', ')})`;
     if (r.action === 'kick' && g.members.me?.permissions.has(P.KickMembers)) { await m.kick('anti-raid').catch(() => {}); note += ' → kicked'; }
     else if (r.action === 'quarantine') { const e = await quarantine(d, g, m, 'anti-raid'); note += e ? ` → flagged only (${e})` : ' → quarantined'; } else note += ' → flagged';
```

### `bot/src/modules/security/raid.ts`

```diff
@@ -3,5 +3,5 @@ import { compileSafe } from '../util.ts';
 
 export type RaidAction = 'flag' | 'quarantine' | 'kick';
-export interface RaidCfg { on: boolean; joins: number; windowSec: number; minAgeDays: number; scoreAt: number; action: RaidAction; patterns: string[]; autoLock: boolean; active: boolean; since?: number }
+export interface RaidCfg { on: boolean; joins: number; windowSec: number; minAgeDays: number; scoreAt: number; action: RaidAction; patterns: string[]; autoLock: boolean; active: boolean; since?: number; ageGate?: boolean }
 export const freshRaid = (): RaidCfg => ({ on: false, joins: 8, windowSec: 10, minAgeDays: 7, scoreAt: 60, action: 'quarantine', patterns: ['^[a-z]+\\d{4,}$', 'free.?nitro', 'discord.?mod'], autoLock: true, active: false });
 export const raidCfg = (s: Store, gid: string): RaidCfg => ({ ...freshRaid(), ...(s.get<RaidCfg>('cfg:antiraid', gid) ?? {}) });
```

### `bot/src/modules/tickets/config.ts`

```diff
@@ -1,4 +1,6 @@
 import type { Store } from '../../storage/store.ts';
 
+export type TranscriptFormat = 'text' | 'html' | 'both';
+export const FORMATS: TranscriptFormat[] = ['text', 'html', 'both'];
 export type Priority = 'low' | 'normal' | 'high' | 'urgent';
 export const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'urgent'];
@@ -8,9 +10,9 @@ export const PRIORITY_COLOR: Record<Priority, number> = { low: 0x57f287, normal:
 /** A ticket type = one button/option on the panel. `category` is WHERE its channels are created; `roles` are who handles it. */
 export interface TicketType { id: string; label: string; emoji?: string; description: string; category?: string; roles: string[]; reasons: string[]; welcome?: string; priority: Priority }
-export interface TicketCfg { types: Record<string, TicketType>; log?: string; transcripts?: string; maxOpen: number; closeReason: boolean; dmTranscript: boolean; namePattern: string }
+export interface TicketCfg { types: Record<string, TicketType>; log?: string; transcripts?: string; maxOpen: number; closeReason: boolean; dmTranscript: boolean; namePattern: string; transcriptFormat: TranscriptFormat }
 export interface Ticket { gid: string; owner: string; type: string; number: number; reason: string; details: string; priority: Priority; created: number; claimed?: string; msg?: string; shot?: string }
 
 export const MAX_TYPES = 25, MAX_BUTTON_TYPES = 10;
-export const freshCfg = (): TicketCfg => ({ types: {}, maxOpen: 1, closeReason: false, dmTranscript: true, namePattern: '{type}-{number}' });
+export const freshCfg = (): TicketCfg => ({ types: {}, maxOpen: 1, closeReason: false, dmTranscript: true, namePattern: '{type}-{number}', transcriptFormat: 'text' });
 export const cfgOf = (s: Store, gid: string): TicketCfg => ({ ...freshCfg(), ...(s.get<TicketCfg>('cfg:tickets', gid) ?? {}) });
 export const saveCfg = (s: Store, gid: string, c: TicketCfg) => s.set('cfg:tickets', gid, c);
@@ -52,4 +54,12 @@ export function formatTranscript(header: string[], lines: Line[]): string {
 }
 
+const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
+/** Self-contained HTML transcript (no scripts, everything escaped). Opens in any browser. */
+export function formatTranscriptHtml(header: string[], lines: Line[]): string {
+  const link = (u: string) => (/^https?:\/\//.test(u) ? `<a href="${esc(u)}" rel="noopener">${esc(u)}</a>` : esc(u));
+  const body = lines.map((l) => `<div class="m"><span class="t">${esc(l.ts)}</span> <b>${esc(l.author)}</b><div class="c">${esc(l.content)}${l.attachments.map((a) => `<div>📎 ${link(a)}</div>`).join('')}</div></div>`).join('\n') || '<p>(no messages)</p>';
+  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(header[0] ?? 'Ticket transcript')}</title><style>body{font:15px/1.5 system-ui,sans-serif;background:#1e1f22;color:#e3e5e8;margin:0;padding:24px;max-width:900px;margin-inline:auto}h1{font-size:1.2rem}pre{background:#2b2d31;padding:12px;border-radius:8px;white-space:pre-wrap}.m{padding:8px 0;border-top:1px solid #3a3c41}.t{color:#949ba4;font-size:.8rem}.c{white-space:pre-wrap;word-break:break-word}a{color:#7aa2ff}</style></head><body><h1>${esc(header[0] ?? 'Ticket transcript')}</h1><pre>${esc(header.join('\n'))}</pre>${body}</body></html>`;
+}
+
 export const PRESETS: Omit<TicketType, 'category' | 'roles'>[] = [
   { id: 'support', label: 'Support', emoji: '🛠️', description: 'Get help from the team', reasons: ['General question', 'Account or access help', 'Something is broken'], priority: 'normal' },
```

### `bot/src/modules/tickets/index.ts`

```diff
@@ -5,5 +5,5 @@ import type { Deps, HCtx, Handler, Module } from '../../core/types.ts';
 import { edit, panel, rows } from '../../ui/componentsV2.ts';
 import { fmtDur } from '../util.ts';
-import { MAX_BUTTON_TYPES, MAX_TYPES, PRESETS, PRIORITIES, PRIORITY_COLOR, PRIORITY_ICON, cfgOf, formatTranscript, isPriority, isStaff, nextNumber, openCount, parseReasons, sanitizeName, saveCfg, slug, ticketName, validPattern, validateType, type Line, type Priority, type Ticket, type TicketCfg, type TicketType } from './config.ts';
+import { FORMATS, MAX_BUTTON_TYPES, MAX_TYPES, PRESETS, PRIORITIES, PRIORITY_COLOR, PRIORITY_ICON, cfgOf, formatTranscript, formatTranscriptHtml, isPriority, isStaff, nextNumber, openCount, parseReasons, sanitizeName, saveCfg, slug, ticketName, validPattern, validateType, type Line, type Priority, type Ticket, type TicketCfg, type TicketType, type TranscriptFormat } from './config.ts';
 
 type Lite = Pick<Deps, 'client' | 'store'>;
@@ -44,5 +44,5 @@ async function refreshCard(guild: Guild, ch: TextChannel, t: Ticket, cfg: Ticket
 
 // ── transcripts + closing ────────────────────────────────────────────────────
-async function buildTranscript(ch: TextChannel, header: string[]) {
+async function buildTranscript(ch: TextChannel, header: string[], format: TranscriptFormat = 'text'): Promise<AttachmentBuilder[]> {
   const lines: Line[] = []; let before: string | undefined;
   for (let k = 0; k < 10; k++) { // up to 1000 messages
@@ -51,5 +51,9 @@ async function buildTranscript(ch: TextChannel, header: string[]) {
     before = b.last()!.id; if (b.size < 100) break;
   }
-  return new AttachmentBuilder(Buffer.from(formatTranscript(header, lines.reverse())), { name: `transcript-${ch.name}.txt` });
+  lines.reverse();
+  const files: AttachmentBuilder[] = [];
+  if (format !== 'html') files.push(new AttachmentBuilder(Buffer.from(formatTranscript(header, lines)), { name: `transcript-${ch.name}.txt` }));
+  if (format !== 'text') files.push(new AttachmentBuilder(Buffer.from(formatTranscriptHtml(header, lines)), { name: `transcript-${ch.name}.html` }));
+  return files;
 }
 const headerOf = (t: Ticket, cfg: TicketCfg, extra: string[] = []) => [`Ticket #${pad(t.number)} · ${cfg.types[t.type]?.label ?? t.type}`, `Opened by: ${t.owner}`, `Reason: ${t.reason}`, `Priority: ${t.priority}`, `Claimed by: ${t.claimed ?? '-'}`, `Opened: ${new Date(t.created).toISOString()}`, ...extra];
@@ -58,12 +62,12 @@ const headerOf = (t: Ticket, cfg: TicketCfg, extra: string[] = []) => [`Ticket #
 async function closeTicket(d: Lite, guild: Guild, ch: TextChannel, by: string, reason: string) {
   const t = ticketOf(d.store, ch.id); if (!t) return false;
-  const cfg = cfgOf(d.store, guild.id), file = await buildTranscript(ch, headerOf(t, cfg, [`Closed by: ${by}`, `Close reason: ${reason || '-'}`]));
+  const cfg = cfgOf(d.store, guild.id), files = await buildTranscript(ch, headerOf(t, cfg, [`Closed by: ${by}`, `Close reason: ${reason || '-'}`]), cfg.transcriptFormat);
   const log = logChannel(d, guild, cfg); let logged = false;
   if (log?.isSendable()) {
     await log.send(panel({ title: `🎫 Ticket #${pad(t.number)} closed`, badge: cfg.types[t.type]?.label ?? t.type, accent: 0x747f8d, icon: 'shield',
       body: [rows([['Opened by', `<@${t.owner}>`], ['Reason', t.reason.slice(0, 100)], ['Claimed by', t.claimed ? `<@${t.claimed}>` : '—'], ['Closed by', `<@${by}>`], ['Close reason', reason ? reason.slice(0, 200) : '—'], ['Open for', fmtDur(Date.now() - t.created)]])] })).catch(() => {});
-    logged = !!(await log.send({ files: [file], allowedMentions: { parse: [] } }).catch(() => null));
+    logged = !!(await log.send({ files, allowedMentions: { parse: [] } }).catch(() => null));
   }
-  if (cfg.dmTranscript) await (await d.client.users.fetch(t.owner).catch(() => null))?.send({ content: `Your ticket **#${pad(t.number)}** in **${guild.name}** was closed${reason ? `: ${reason.slice(0, 200)}` : '.'} Transcript attached.`, files: [new AttachmentBuilder(file.attachment as Buffer, { name: file.name ?? 'transcript.txt' })] }).catch(() => {});
+  if (cfg.dmTranscript) await (await d.client.users.fetch(t.owner).catch(() => null))?.send({ content: `Your ticket **#${pad(t.number)}** in **${guild.name}** was closed${reason ? `: ${reason.slice(0, 200)}` : '.'} Transcript attached.`, files: files.map((f) => new AttachmentBuilder(f.attachment as Buffer, { name: f.name ?? 'transcript.txt' })) }).catch(() => {});
   audit(d.store, d.client, { guildId: guild.id, userId: by, feature: 'ticket.close', phase: 'ok', detail: `#${t.number} ${reason}`.slice(0, 200) });
   d.store.del('ticket', ch.id); await ch.delete(`ticket #${t.number} closed by ${by}`).catch(() => {});
@@ -80,5 +84,5 @@ const needStaff = (c: HCtx, t: Ticket) => (staffOf(c, t) ? null : '⛔ Only tick
 const typeOr = (cfg: TicketCfg, id: unknown) => { const k = slug(String(id ?? '')); return cfg.types[k] ? { ty: cfg.types[k] } : { err: `Unknown type \`${k}\`. Types: ${Object.keys(cfg.types).map((x) => `\`${x}\``).join(', ') || 'none yet — use /ticket quicksetup'}.` }; };
 const settings = (cfg: TicketCfg) => panel({ title: 'Ticket settings', accent: 0x5865f2, icon: 'shield', ephemeral: true,
-  body: [rows([['Types', Object.keys(cfg.types).length], ['Log channel', cfg.log ? `<#${cfg.log}>` : '—'], ['Transcripts to', cfg.transcripts ? `<#${cfg.transcripts}>` : cfg.log ? 'log channel' : '—'], ['Max open per user', cfg.maxOpen], ['Close reason required', cfg.closeReason ? 'yes' : 'no'], ['DM transcript to opener', cfg.dmTranscript ? 'yes' : 'no'], ['Channel names', `\`${cfg.namePattern}\``]])] });
+  body: [rows([['Types', Object.keys(cfg.types).length], ['Log channel', cfg.log ? `<#${cfg.log}>` : '—'], ['Transcripts to', cfg.transcripts ? `<#${cfg.transcripts}>` : cfg.log ? 'log channel' : '—'], ['Max open per user', cfg.maxOpen], ['Close reason required', cfg.closeReason ? 'yes' : 'no'], ['DM transcript to opener', cfg.dmTranscript ? 'yes' : 'no'], ['Transcript format', cfg.transcriptFormat], ['Channel names', `\`${cfg.namePattern}\``]])] });
 const sendable = (ch: any) => !!ch?.isSendable?.() && ch.guild;
 
@@ -91,4 +95,5 @@ export const H: Record<string, Handler> = {
     if (a.close_reason !== undefined) cfg.closeReason = !!a.close_reason;
     if (a.dm_transcript !== undefined) cfg.dmTranscript = !!a.dm_transcript;
+    if (a.transcript_format) { const f = String(a.transcript_format).toLowerCase() as TranscriptFormat; if (!FORMATS.includes(f)) return `⛔ transcript_format: ${FORMATS.join(' | ')}`; cfg.transcriptFormat = f; }
     if (a.name_pattern) { if (!validPattern(String(a.name_pattern))) return '⛔ Name pattern must be ≤ 40 characters and include `{number}`. Tokens: `{type}` `{number}` `{user}`.'; cfg.namePattern = String(a.name_pattern); }
     saveCfg(c.store, c.guild.id, cfg); return settings(cfg);
@@ -157,5 +162,5 @@ export const H: Record<string, Handler> = {
   async 'ticket.transcript'(c) {
     const h = here(c); if (typeof h === 'string') return h; if (!staffOf(c, h.t) && h.t.owner !== c.actor.id) return '⛔ Only staff or the opener can do that.';
-    return { files: [await buildTranscript(h.ch, headerOf(h.t, h.cfg))] };
+    return { files: await buildTranscript(h.ch, headerOf(h.t, h.cfg), h.cfg.transcriptFormat) };
   },
   async 'ticket.adduser'(c) {
```

### `bot/src/modules/util.ts`

```diff
@@ -29,4 +29,17 @@ export function parseDurationMs(raw: unknown, defaultUnit: 's' | 'm' | 'h' = 'm'
   return Math.round(val * mult);
 }
+const DUR_UNIT = 'seconds|second|secs|sec|s|minutes|minute|mins|min|m|hours|hour|hrs|hr|h|days|day|d|weeks|week|wks|wk|w';
+/** "1d 12h 30m", "1h30m", "90m", "2 hours" → ms. A unit is required (a bare number is rejected). Null if invalid or zero. */
+export function parseDurationStrict(raw: unknown): number | null {
+  const s = String(raw ?? '').trim().toLowerCase().replace(/[,\s]+/g, '').replace(/and/g, '');
+  if (!s || !new RegExp(`^(?:\\d+(?:\\.\\d+)?(?:${DUR_UNIT}))+$`).test(s)) return null;
+  let total = 0;
+  for (const m of s.matchAll(new RegExp(`(\\d+(?:\\.\\d+)?)(${DUR_UNIT})`, 'g'))) {
+    const u = m[2][0];
+    total += Number(m[1]) * (u === 's' ? 1000 : u === 'h' ? 3_600_000 : u === 'd' ? 86_400_000 : u === 'w' ? 604_800_000 : 60_000);
+  }
+  const ms = Math.round(total);
+  return ms > 0 ? ms : null;
+}
 export function parseDurationMinutes(raw: unknown): number | undefined {
   const ms = parseDurationMs(raw, 'm');
```

### `bot/src/registry/defs.ts`

```diff
@@ -89,6 +89,6 @@ d('backups', 'backup', 'delete', 'Delete a snapshot', { t: 1, risk: true, o: 'id
 d('afk', 'afk', 'set', 'Go AFK (mentions are logged and summarised)', { cd: 5000, o: 'reason:s' });
 d('afk', 'afk', 'clear', 'Clear someone else’s AFK', { g: 3, o: 'user:u!' });
-d('giveaways', 'giveaway', 'start', 'Start a giveaway', { g: 2, risk: true, o: 'prize:s!,minutes:i!,winners:i,role:r,excluded_role:r,bypass_role:r,min_level:i,min_age_days:i,min_server_days:i,min_coins:i,entry_cost:i,bonus_role:r,bonus_entries:i,max_entries:i,claim_hours:i,claim_channel:c,channel:c,host:u,sponsor:s,description:s,accent_color:s,image_url:s,ping_role:r,dm_winner:b,duration:s', ax: axis({ minutes: [1, 5, 10, 30, 60, 180, 360, 720, 1440, 4320, 10080], winners: range(1, 10), min_level: [0, 1, 5, 10, 20, 30], bonus_entries: [1, 2, 3, 5], claim_hours: [0, 6, 24, 48, 72] }) });
-d('giveaways', 'giveaway', 'edit', 'Edit an active or paused giveaway', { g: 2, risk: true, o: 'message_id:s!,prize:s,add_minutes:i,duration:s,winners:i,description:s,sponsor:s,max_entries:i,claim_hours:i,accent_color:s' });
+d('giveaways', 'giveaway', 'start', 'Start a giveaway', { g: 2, risk: true, o: 'prize:s!,duration:s!,winners:i,role:r,excluded_role:r,bypass_role:r,min_level:i,min_age_days:i,min_server_days:i,min_coins:i,entry_cost:i,bonus_role:r,bonus_entries:i,max_entries:i,claim_hours:i,claim_channel:c,channel:c,host:u,sponsor:s,description:s,accent_color:s,image_url:s,ping_role:r,dm_winner:b', ax: axis({ duration: ['10m', '30m', '1h', '3h', '6h', '12h', '1d', '3d', '1w'], winners: range(1, 10), min_level: [0, 1, 5, 10, 20, 30], bonus_entries: [1, 2, 3, 5], claim_hours: [0, 6, 24, 48, 72] }) });
+d('giveaways', 'giveaway', 'edit', 'Edit an active or paused giveaway', { g: 2, risk: true, o: 'message_id:s!,prize:s,add_time:s,duration:s,winners:i,description:s,sponsor:s,max_entries:i,claim_hours:i,accent_color:s' });
 d('giveaways', 'giveaway', 'pause', 'Pause or resume an active giveaway', { g: 2, risk: true, o: 'message_id:s!,paused:b' });
 d('giveaways', 'giveaway', 'end', 'End a giveaway now', { g: 2, risk: true, o: 'message_id:s!' });
@@ -126,5 +126,5 @@ d('economy', 'embed', 'send', 'Send a saved embed template', { p: 'ManageMessage
 
 // ── tickets / giveaways (Bravers/Astra) ──────────────────────────────────────
-d('tickets', 'ticket', 'setup', 'Log channel, transcripts and ticket rules', { p: 'ManageGuild', risk: true, e: true, o: 'log:c,transcripts:c,max_open:i,close_reason:b,dm_transcript:b,name_pattern:s' });
+d('tickets', 'ticket', 'setup', 'Log channel, transcripts and ticket rules', { p: 'ManageGuild', risk: true, e: true, o: 'log:c,transcripts:c,max_open:i,close_reason:b,dm_transcript:b,name_pattern:s,transcript_format:s' });
 d('tickets', 'ticket', 'quicksetup', 'Add Support, Report, Appeal and Partnership types', { p: 'ManageGuild', risk: true, o: 'category:c,role:r,log:c' });
 d('tickets', 'ticket', 'type-add', 'Add a ticket type: label, where, reasons, handlers', { p: 'ManageGuild', risk: true, o: 'id:s!,label:s!,category:c,role:r,emoji:s,description:s,reasons:s,welcome:s,priority:s' });
@@ -226,4 +226,37 @@ d('prefix', 'prefix', 'show', 'Show the current server command prefix');
 d('core', 'help', 'help', 'Show prefix & slash command help', { o: 'command:s' });
 
+// ── security & server-management additions ───────────────────────────────────
+d('honeypot', 'honeypot', 'setup', 'Make a channel a trap: anyone who posts is punished', { t: 1, risk: true, e: true, o: 'channel:c!' });
+d('honeypot', 'honeypot', 'action', 'Set the trap punishment', { t: 1, risk: true, e: true, o: 'action:s!' });
+d('honeypot', 'honeypot', 'disable', 'Turn the honeypot off', { t: 1, risk: true });
+d('honeypot', 'honeypot', 'status', 'Show the honeypot settings', { t: 1, e: true });
+d('joingate', 'joingate', 'enable', 'Screen new joins by account age and join speed', { t: 1, risk: true, e: true, o: 'enabled:b' });
+d('joingate', 'joingate', 'min-age', 'Flag accounts newer than this many days', { t: 1, risk: true, e: true, o: 'days:i!' });
+d('joingate', 'joingate', 'raid-threshold', 'Lock down when joins exceed N in S seconds', { t: 1, risk: true, e: true, o: 'joins:i!,seconds:i!' });
+d('joingate', 'joingate', 'unlock', 'End a raid lockdown and restore channels', { t: 1, risk: true, cd: 30000 });
+d('joingate', 'joingate', 'status', 'Show the join gate settings', { t: 1, e: true });
+d('antiscam', 'antiscam', 'enable', 'Block scam links and dangerous files', { t: 1, risk: true, e: true, o: 'enabled:b,timeout_minutes:i' });
+d('antiscam', 'antiscam', 'toggle-executables', 'Allow or block .exe/.scr/.bat/.vbs/.msi/.ps1 files', { t: 1, risk: true, e: true });
+d('antiscam', 'antiscam', 'whitelist-domain', 'Allow or un-allow a domain', { t: 1, risk: true, e: true, o: 'domain:s!,remove:b' });
+d('antiscam', 'antiscam', 'status', 'Show the anti-scam settings', { t: 1, e: true });
+d('security', 'antinuke', 'restore-snapshot', 'Recreate deleted roles and channels from the latest snapshot', { t: 0, risk: true, cd: 60000 });
+d('firewall', 'webhookguard', 'enable', 'Delete webhooks made by untrusted members at once', { t: 1, risk: true, e: true, o: 'enabled:b' });
+d('firewall', 'webhookguard', 'status', 'Show the webhook guard', { t: 1, e: true });
+d('firewall', 'botguard', 'botguard', 'What to do with unapproved bots: allow, quarantine or ban', { t: 1, risk: true, e: true, o: 'mode:s!' });
+d('invites', 'invites', 'invites', 'See who someone invited', { o: 'user:u', cd: 3000 });
+d('invites', 'invite-leaderboard', 'invite-leaderboard', 'Top inviters in this server', { cd: 5000 });
+d('invites', 'invitelog', 'invitelog', 'Log joins and leaves with who invited each member', { p: 'ManageGuild', g: 1, risk: true, e: true, o: 'channel:c!,enabled:b' });
+d('sticky', 'sticky', 'set', 'Keep a message at the bottom of a channel', { p: 'ManageMessages', g: 2, risk: true, o: 'message:s!,channel:c,title:s' });
+d('sticky', 'sticky', 'remove', 'Remove the sticky message from a channel', { p: 'ManageMessages', g: 2, o: 'channel:c' });
+d('sticky', 'sticky', 'list', 'List sticky messages', { p: 'ManageMessages', g: 2, e: true });
+d('sticky', 'autoslowmode', 'enable', 'Slow a channel down automatically during chat spikes', { p: 'ManageChannels', g: 2, risk: true, e: true, o: 'msgs_per_10s:i!' });
+d('sticky', 'autoslowmode', 'disable', 'Turn auto-slowmode off', { p: 'ManageChannels', g: 2, risk: true });
+d('reactionrole', 'embed', 'create', 'Build and post a custom embed', { p: 'ManageMessages', g: 2, risk: true, e: true, o: 'title:s!,description:s!,color:s,image:s,thumbnail:s,footer:s,channel:c' });
+d('reactionrole', 'reactionrole', 'add', 'Add a role button to one of my messages (max 5)', { p: 'ManageRoles', g: 1, risk: true, o: 'message_id:s!,role:r!,label:s,emoji:s,style:s,channel:c' });
+d('reactionrole', 'reactionrole', 'remove', 'Remove a role button', { p: 'ManageRoles', g: 1, risk: true, o: 'message_id:s!,role:r!,channel:c' });
+d('reactionrole', 'reactionrole', 'panel', 'Post an embed with up to 5 role buttons', { p: 'ManageRoles', g: 1, risk: true, e: true, o: 'title:s!,roles:s!,description:s,color:s,channel:c' });
+d('cleanup', 'cleanup-stale', 'cleanup-stale', 'Remove old giveaways, orphaned tickets and data of servers the bot left', { t: 1, risk: true, e: true, cd: 30000 });
+d('cleanup', 'botstats', 'botstats', 'Servers, modules, uptime, RAM and storage', { p: 'ManageGuild', g: 2, e: true, cd: 5000 });
+
 // ── quick top-level commands & aliases ───────────────────────────────────────
 B.push(...quickBases());
```

### `bot/src/registry/quick.ts`

```diff
@@ -6,4 +6,4 @@ export const quickBases = (): Base[] => [
   makeBase('quick', 'ping', 'ping', 'Bot latency and server count', { cd: 2000 }),
   makeBase('quick', 'commands', 'commands', 'List every command group', { cd: 2000 }),
-  ...ALIASES.map((a) => makeBase('quick', a.root, a.name, a.desc, { p: a.p, o: a.o, risk: a.risk, g: a.g, cd: 1500 })),
+  ...ALIASES.map((a) => makeBase('quick', a.root, a.name, a.desc, { p: a.p, o: a.o, risk: a.risk, g: a.g, t: a.t, cd: 1500 })),
 ];
```

### `bot/src/runtime.ts`

```diff
@@ -217,4 +217,5 @@ class EclipseRuntime {
       G.GuildMessageReactions,
       G.GuildVoiceStates,
+      G.GuildInvites,
     ];
 
@@ -229,8 +230,18 @@ class EclipseRuntime {
         GuildScheduledEventManager: 0,
         VoiceStateManager: 0,
+        GuildInviteManager: 0,
+        GuildEmojiManager: 0,
+        GuildStickerManager: 0,
+        StageInstanceManager: 0,
+        ThreadManager: 0,
+        ThreadMemberManager: 0,
+        ReactionUserManager: 0,
       }),
       sweepers: {
         ...Options.DefaultSweeperSettings,
         messages: { interval: 300, lifetime: 600 },
+        // Hourly: forget cached users and members (never the bot or the owner). Features fetch what they need on demand.
+        users: { interval: 3600, filter: () => (u) => u.id !== u.client.user?.id },
+        guildMembers: { interval: 3600, filter: () => (m) => m.id !== m.client.user?.id && m.id !== m.guild.ownerId },
       },
     });
```

### `bot/src/storage/store.ts`

```diff
@@ -66,4 +66,9 @@ export class Store {
     return [...this.col(c)].filter(([k]) => k.startsWith(prefix)) as [string, T][];
   }
+  /** Collection names, for cleanup and diagnostics. */
+  names(): string[] { return [...this.d.keys()]; }
+  /** Size of the saved state in bytes (computed on demand; used by /botstats and cleanup). */
+  approxBytes(): number { return Buffer.byteLength(JSON.stringify(this.snapshot())); }
+  get backend(): 'supabase' | 'local' | 'memory' { return !this.file ? 'memory' : this.remote ? 'supabase' : 'local'; }
   private dirty() {
     if (!this.file || this.timer) return;
```

### `bot/tests/prefix.test.ts`

```diff
@@ -46,12 +46,9 @@ test('bindArgs maps mentions, numbers and trailing text', async () => {
   assert.equal(((await bindArgs(guild, kick, ['ghost'])) as any).err, '`user`: give a mention or user ID.');
   const gw = resolveBase(['giveaway', 'start'])!.base;
-  const g: any = await bindArgs(guild, gw, tokenize('"Nitro" 10'));
+  const g: any = await bindArgs(guild, gw, tokenize('"Nitro" 2h'));
   assert.equal(g.a.prize, 'Nitro');
-  assert.equal(g.a.minutes, 10);
-  assert.match(usage('e.', gw), /^Usage: `e\.giveaway start <prize> <minutes>/);
-
-  // Duration shorthand also works on minutes option
-  const gwDur: any = await bindArgs(guild, gw, tokenize('"Nitro" 2h'));
-  assert.equal(gwDur.a.minutes, 120);
+  assert.equal(g.a.duration, '2h');
+  assert.ok(!gw.opts.some((o) => o.n === 'minutes'), 'the minutes option is gone');
+  assert.match(usage('e.', gw), /^Usage: `e\.giveaway start <prize> <duration>/);
 });
 
```

### `bot/tests/registry.test.ts`

```diff
@@ -31,5 +31,5 @@ test('ROOT_DESC maps every slash root cleanly with no stale keys', () => {
 });
 test('slash payload stays within Discord limits', () => {
-  const cmds = buildCommands(); assert.equal(cmds.length, 52, `${cmds.length} top-level`);
+  const cmds = buildCommands(); assert.equal(cmds.length, 67, `${cmds.length} top-level`); // Discord allows 100
   for (const c of cmds) {
     assert.ok(JSON.stringify(c).length < 6000, `${c.name} payload too big`); assert.ok(!c.options || c.options.length <= 25, c.name);
```

### `bot/tests/verify-levels.test.ts`

```diff
@@ -16,2 +16,16 @@ test('verify setup takes a level; role is first so the prefix form works', () =>
   assert.deepEqual(b.opts.slice(0, 2).map((o) => o.n), ['role', 'level']); assert.equal(b.opts.find((o) => o.n === 'mode')!.req, false);
 });
+
+import { parseDurationStrict } from '../src/modules/util.ts';
+import { drawWinners } from '../src/modules/giveaways/index.ts';
+test('giveaway durations need a unit and accept compound values; minutes option is removed', () => {
+  assert.equal(parseDurationStrict('30m'), 1_800_000); assert.equal(parseDurationStrict('2h'), 7_200_000); assert.equal(parseDurationStrict('1d 12h'), 129_600_000);
+  assert.equal(parseDurationStrict('1h30m'), 5_400_000); assert.equal(parseDurationStrict('2 hours'), 7_200_000); assert.equal(parseDurationStrict('1.5h'), 5_400_000);
+  assert.equal(parseDurationStrict('1w'), 604_800_000); assert.equal(parseDurationStrict('1 day and 2 hours'), 93_600_000);
+  for (const bad of ['30', '0m', 'abc', '', 'm', '10x', '-5m']) assert.equal(parseDurationStrict(bad), null, bad);
+  const start = catalog.base('giveaway', 'start')!, edit = catalog.base('giveaway', 'edit')!;
+  assert.ok(!start.opts.some((o) => o.n === 'minutes') && start.opts.find((o) => o.n === 'duration')!.req);
+  assert.deepEqual(start.opts.slice(0, 2).map((o) => o.n), ['prize', 'duration']);
+  assert.ok(!edit.opts.some((o) => o.n === 'add_minutes') && edit.opts.some((o) => o.n === 'add_time'));
+  assert.equal(typeof drawWinners, 'function');
+});
```
