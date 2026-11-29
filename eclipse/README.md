# Eclipse

Modular Discord bot (TypeScript, discord.js 14.28). Lives in `eclipse/`, separate from the portfolio site at the repo root.

```
src/registry/  catalog.ts (derived-entry index) · defs.ts (129 base features × preset axes = 60k+ entries)
src/core/      dispatch (toggle→perms→cooldown→audit→handler) · hierarchy · limiter · audit · scheduler · commands
src/modules/   one lazily-imported file per module (moderation, automod, security, economy, tickets, ai, games, …)
src/storage/   JSON store (atomic, debounced). tests/ scripts/
```

**How 60k entries stay cheap:** entries are not stored. A base feature (e.g. `mod tempban`) declares preset axes (hours × reason × delete-days); entry ids are prefix-sum offsets and the preset is decoded from the ordinal on demand. Only ~30 slash commands are registered; every preset runs via `/eclipse run feature:<autocomplete>`.

## Components V2 control plane
`src/ui/componentsV2.ts` builds every card (Container → Section+thumbnail → Separator → `> ` status rows → select/buttons) and **throws in tests if a payload exceeds 40 components / 10 top-level / 4,000 text chars or mixes `content`/`embeds`**. Icons are generated PNGs in `assets/` (`npx tsx scripts/make-icons.ts`) referenced as `attachment://shield.png`.

| Module (folder) | Commands | Rank needed |
|---|---|---|
| `staff/` | `/staff panel`, `/trust` | Extra Owner+ (Extra Owners: Owner only) |
| `security/` | `/dashboard`, `/antinuke …`, `/antiraid …` | thresholds/punishment/restore: Owner; rest Extra Owner+; quarantine: Trusted Mod+ |
| `verification/` | `/verify setup|status|override` | setup Extra Owner+, override Trusted Mod+ |
| `backups/` | `/backup create|list|diff|auto|delete|restore` | restore Owner only; rest Extra Owner+ |
| `afk/` | `/afk set|clear` | clear: Extra Mod+ |
| `giveaways/` | `/giveaway start|end|reroll` + Enter/Participants buttons | Trusted Mod+ |

Ranks: **Owner (0) › Extra Owner (1) › Trusted Mod (2) › Extra Mod (3)**. Delegated ranks (`grant`) work *instead of* a Discord permission; `tier` requirements ignore Discord permissions entirely. Staff cannot moderate someone of equal/higher rank.

## Extra tools (`src/modules/extra/tools.ts`)
210 pure utilities in 9 roots (`/text`, `/codec`, `/analyze`, `/math`, `/convert`, `/time`, `/fun`, `/gen`, `/color`). Each is one catalog feature with one handler, and each takes a single optional `input`. No network calls.

## Honest limits
- Audio: queue engine is real; **no playback** (needs `@discordjs/voice` + a stream provider + an adapter that is not written). `/music status` says so.
- AI: needs `AI_API_URL/KEY/MODEL`; otherwise an explicit setup notice. `/ai research` has no web search.
- Storage is a single-process JSON file; swap `Store` for SQLite/Postgres before multi-shard.
- Backup restore is **additive only** (recreates missing roles/categories/channels + overwrites; never deletes/edits, never changes guild settings). Anti-nuke auto-restore uses the same function.
- Vanity-URL changes are detected and punished but cannot be rolled back (no API for it). Dashboard/staff/verify/backup/giveaway buttons are rank-gated; older modules' buttons (tickets, economy, games…) rely on per-feature checks only.
- Role-granting/targeted invites rely on Discord accepting `roles`/`targetUser`; API rejections are shown, not hidden.
- Akinator uses a built-in 40-character table, not the real Akinator service.
- Privileged intents (Server Members, Message Content) must be enabled in the Developer Portal.
