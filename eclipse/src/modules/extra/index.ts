import type { Handler } from '../../core/types.js';
import { TOOLS } from './tools.js';

/** One handler per tool. Tool errors come back as a visible notice instead of an exception. */
export const H: Record<string, Handler> = {};
for (const [root, spec] of Object.entries(TOOLS)) for (const [name, t] of Object.entries(spec)) {
  H[`${root}.${name}`] = async (c) => {
    try { return { content: t.fn(String(c.a.input ?? '')).slice(0, 1900) || '—', allowedMentions: { parse: [] as never[] } }; }
    catch (e) { return `⚠️ ${(e as Error).message}`; }
  };
}
