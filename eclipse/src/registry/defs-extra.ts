import { makeBase, type Base } from './catalog.js';
import { TOOLS } from '../modules/extra/tools.js';

/** One catalog base per extra tool (module `extra`). Handlers live in modules/extra/index.ts. */
export const extraBases = (): Base[] => Object.entries(TOOLS).flatMap(([root, spec]) => Object.entries(spec).map(([name, t]) => makeBase('extra', root, name, t.desc, { o: 'input:s', cd: 1500 })));
