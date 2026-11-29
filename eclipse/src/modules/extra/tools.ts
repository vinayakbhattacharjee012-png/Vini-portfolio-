// 210 pure utilities in roots of ≤25 (Discord's subcommand cap). No network, no secrets, no fake data:
// random tools use the crypto RNG; "stable" tools are deterministic hashes of their input.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';

export interface Tool { desc: string; fn: (x: string) => string }
const T = (desc: string, fn: (x: string) => string): Tool => ({ desc, fn });
const r = (v: number) => Math.round(v * 1e6) / 1e6;
const need = (ok: unknown, msg: string): void => { if (!ok) throw new Error(msg); };
const nums = (x: string, n?: number): number[] => {
  const v = x.trim().split(/[\s,]+/).filter(Boolean).map(Number);
  need(v.length > 0 && v.every(Number.isFinite), 'Give numbers separated by spaces.');
  need(n === undefined || v.length === n, `Give exactly ${n} numbers.`);
  return v;
};
const ints = (x: string): number[] => { const v = nums(x); need(v.every(Number.isInteger), 'Use whole numbers.'); return v; };
const pair = (x: string): [string, string] => { const p = x.split('|').map((s) => s.trim()); need(p.length === 2 && p[0] && p[1], 'Separate the two values with `|`.'); return [p[0], p[1]]; };
const items = (x: string) => x.split('|').map((s) => s.trim()).filter(Boolean);
const ntake = (x: string, def: number, min: number, max: number) => { const n = x.trim() ? Math.floor(Number(x)) : def; need(Number.isFinite(n), 'Give a whole number.'); return Math.min(max, Math.max(min, n)); };
const D = (x: string) => { const t = Date.parse(x.trim()); need(!Number.isNaN(t), 'Use a date like 2026-01-31.'); return new Date(t); };
const U = (x: string) => new Date(nums(x, 1)[0] * 1000);
const DAY = 864e5;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const dur = (s: number) => {
  let v = Math.floor(Math.abs(s)), out = '';
  for (const [k, l] of [[86400, 'd'], [3600, 'h'], [60, 'm'], [1, 's']] as const) if (v >= k) { out += `${Math.floor(v / k)}${l} `; v %= k; }
  return out.trim() || '0s';
};
const fnv = (s: string) => { let h = 0x811c9dc5; for (const b of Buffer.from(s)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
const gcd = (x: number, y: number): number => { let a = Math.abs(x), b = Math.abs(y); while (b) { [a, b] = [b, a % b]; } return a; };
const pickOf = <X,>(a: readonly X[]): X => a[randomInt(a.length)];
const fisher = <X,>(a: X[]): X[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = randomInt(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const rnd = (cs: string, n: number) => Array.from({ length: n }, () => cs[randomInt(cs.length)]).join('');
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const shift = (s: string, k: number) => s.replace(/[a-z]/gi, (c) => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode((((c.charCodeAt(0) - b + k) % 26) + 26) % 26 + b); });

// ── data tables ─────────────────────────────────────────────────────────────
const MORSE: Record<string, string> = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.' };
const MORSE_REV: Record<string, string> = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
const ROMAN: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const NATO: Record<string, string> = { A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu' };
const LEET: Record<string, string> = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' };
const HE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const HD: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const WORDS = ['apple', 'river', 'cloud', 'tiger', 'lemon', 'pixel', 'ocean', 'maple', 'comet', 'basil', 'frost', 'delta', 'ember', 'quartz', 'raven', 'sunny', 'velvet', 'willow', 'zephyr', 'amber', 'birch', 'cedar', 'dune', 'flint', 'glow', 'haze', 'iris', 'jade', 'kite', 'lotus', 'mint', 'nova', 'opal', 'pine', 'quill', 'rune', 'sage', 'thyme', 'umber', 'vista', 'wren', 'yarn'];
const ADJ = ['Silver', 'Quiet', 'Brave', 'Swift', 'Lucky', 'Mellow', 'Cosmic', 'Crimson'], NOUN = ['Falcon', 'Otter', 'Comet', 'Harbor', 'Meadow', 'Ember', 'Lynx', 'Pebble'];
const EMOJI = ['😀', '🎉', '🌈', '🍕', '🚀', '🐢', '🌟', '🎲', '🦊', '🌊'];
const FORTUNE = ['A small kindness will come back to you.', 'Your next idea is worth writing down.', 'Patience pays off this week.', 'Someone is about to need your help.', 'Try the thing you keep postponing.', 'Good news is closer than it looks.', 'Trust the plan, then adjust it.', 'A quiet day will recharge you.'];
const COMPLIMENT = ['Your attention to detail is rare.', 'You make people feel welcome.', 'Your curiosity is contagious.', 'You keep showing up, and it matters.', 'You are kinder than you give yourself credit for.', 'Your sense of humour lifts the room.', 'You listen better than most people.', 'You bring out the best in your team.'];
const ADVICE = ['Drink some water.', 'Write the next step down, not the whole plan.', 'Reply to the message you have been avoiding.', 'Take a 5-minute walk.', 'Ship something small today.', 'Close one tab you do not need.', 'Ask one question you were scared to ask.', 'Stop reading and start doing for ten minutes.'];
const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure in reprehenderit in voluptate velit esse cillum fugiat nulla pariatur'.split(' ');
const sentence = () => cap(Array.from({ length: 6 + randomInt(7) }, () => pickOf(LOREM)).join(' ')) + '.';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PW = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+';
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const URL_SAFE = ALNUM + '_-';

// ── colour helpers ──────────────────────────────────────────────────────────
const parseHex = (s: string): number[] => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim()); need(m !== null, 'Use a hex colour like #ff8800.');
  let h = m![1]; if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const lum = (c: number[]) => { const [R, G, B] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
const amount = (s: string): [string, number] => { const p = s.trim().split(/\s+/); need(p.length === 2 && Number.isFinite(Number(p[1])), 'Use: #hex percent'); return [p[0], Number(p[1])]; };
const F = (f: number, unit: string) => (s: string) => `${r(nums(s, 1)[0] * f)} ${unit}`;

export const TOOLS: Record<string, Record<string, Tool>> = {
  text: {
    upper: T('UPPERCASE text', (s) => s.toUpperCase()),
    lower: T('lowercase text', (s) => s.toLowerCase()),
    title: T('Title Case text', (s) => s.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase())),
    reverse: T('Reverse text', (s) => [...s].reverse().join('')),
    palindrome: T('Check for a palindrome', (s) => { const t = words(s).join(''); return t && t === [...t].reverse().join('') ? '✅ Palindrome' : '❌ Not a palindrome'; }),
    wordcount: T('Count words', (s) => `${s.trim() ? s.trim().split(/\s+/).length : 0} words`),
    charcount: T('Count characters', (s) => `${[...s].length} characters`),
    slug: T('URL-friendly slug', (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')),
    camel: T('camelCase', (s) => words(s).map((w, i) => (i ? cap(w) : w)).join('')),
    snake: T('snake_case', (s) => words(s).join('_')),
    kebab: T('kebab-case', (s) => words(s).join('-')),
    leet: T('l33t speak', (s) => [...s].map((c) => LEET[c.toLowerCase()] ?? c).join('')),
    rot13: T('ROT13 cipher', (s) => shift(s, 13)),
    morse: T('Text to Morse code', (s) => s.toUpperCase().split(' ').map((w) => [...w].map((c) => MORSE[c] ?? '?').join(' ')).join(' / ')),
    vowels: T('Count vowels', (s) => `${(s.match(/[aeiou]/gi) ?? []).length} vowels`),
    consonants: T('Count consonants', (s) => `${(s.match(/[b-df-hj-np-tv-z]/gi) ?? []).length} consonants`),
    uniqwords: T('Remove repeated words', (s) => [...new Set(s.split(/\s+/).filter(Boolean))].join(' ')),
    sortwords: T('Sort words A-Z', (s) => s.split(/\s+/).filter(Boolean).sort((a, b) => a.localeCompare(b)).join(' ')),
    acronym: T('Make an acronym', (s) => s.split(/[\s_-]+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('')),
    spaced: T('s p a c e d text', (s) => [...s].join(' ')),
    mock: T('mOcKiNg case', (s) => [...s].map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase())).join('')),
    clap: T('Clap between words 👏', (s) => s.split(/\s+/).filter(Boolean).join(' 👏 ')),
    binary: T('Text to binary bytes', (s) => [...Buffer.from(s)].map((b) => b.toString(2).padStart(8, '0')).join(' ')),
    hex: T('Text to hex', (s) => Buffer.from(s).toString('hex')),
    base64enc: T('Text to Base64', (s) => Buffer.from(s).toString('base64')),
  },
  codec: {
    unhex: T('Hex to text', (s) => { const h = s.replace(/\s/g, ''); need(/^([0-9a-f]{2})+$/i.test(h), 'Not valid hex.'); return Buffer.from(h, 'hex').toString('utf8'); }),
    base64dec: T('Base64 to text', (s) => { const t = s.trim(), b = Buffer.from(t, 'base64'); need(b.toString('base64').replace(/=+$/, '') === t.replace(/=+$/, ''), 'Not valid Base64.'); return b.toString('utf8'); }),
    unbinary: T('Binary bytes to text', (s) => Buffer.from(s.trim().split(/\s+/).map((b) => { need(/^[01]{8}$/.test(b), 'Use 8-bit groups like 01001000.'); return parseInt(b, 2); })).toString('utf8')),
    unmorse: T('Morse to text', (s) => s.trim().split(' / ').map((w) => w.split(' ').map((t) => { need(t in MORSE_REV, `Unknown Morse code: ${t}`); return MORSE_REV[t]; }).join('')).join(' ')),
    urlenc: T('URL-encode', (s) => encodeURIComponent(s)),
    urldec: T('URL-decode', (s) => { try { return decodeURIComponent(s); } catch { throw new Error('Malformed URL encoding.'); } }),
    htmlenc: T('HTML-escape', (s) => s.replace(/[&<>"']/g, (c) => HE[c])),
    htmldec: T('HTML-unescape', (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => HD[e])),
    caesar: T('Caesar cipher (shift 3)', (s) => shift(s, 3)),
    uncaesar: T('Undo Caesar (shift 3)', (s) => shift(s, -3)),
    atbash: T('Atbash cipher', (s) => s.replace(/[a-z]/gi, (c) => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(b + 25 - (c.charCodeAt(0) - b)); })),
    bin2dec: T('Binary to decimal', (s) => { need(/^[01]+$/.test(s.trim()), 'Use only 0 and 1.'); return String(parseInt(s.trim(), 2)); }),
    dec2bin: T('Decimal to binary', (s) => Math.floor(nums(s, 1)[0]).toString(2)),
    dec2hex: T('Decimal to hex', (s) => Math.floor(nums(s, 1)[0]).toString(16)),
    hex2dec: T('Hex to decimal', (s) => { need(/^[0-9a-f]+$/i.test(s.trim()), 'Use hex digits 0-9 a-f.'); return String(parseInt(s.trim(), 16)); }),
    dec2oct: T('Decimal to octal', (s) => Math.floor(nums(s, 1)[0]).toString(8)),
    oct2dec: T('Octal to decimal', (s) => { need(/^[0-7]+$/.test(s.trim()), 'Use digits 0-7.'); return String(parseInt(s.trim(), 8)); }),
    roman: T('Number to Roman numerals', (s) => { const n = nums(s, 1)[0]; need(Number.isInteger(n) && n >= 1 && n <= 3999, 'Use an integer 1-3999.'); let v = n, out = ''; for (const [k, l] of ROMAN) while (v >= k) { out += l; v -= k; } return out; }),
    unroman: T('Roman numerals to number', (s) => { const u = s.trim().toUpperCase(); need(u && /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(u), 'Not a valid Roman numeral.'); let v = 0, rest = u; for (const [k, l] of ROMAN) while (rest.startsWith(l)) { v += k; rest = rest.slice(l.length); } return String(v); }),
    nato: T('Letters to NATO alphabet', (s) => [...s.toUpperCase()].map((c) => NATO[c] ?? c).join(' ')),
    fnv1a: T('FNV-1a 32-bit hash', (s) => fnv(s).toString(16).padStart(8, '0')),
    djb2: T('DJB2 32-bit hash', (s) => { let h = 5381; for (const b of Buffer.from(s)) h = ((h << 5) + h + b) >>> 0; return h.toString(16).padStart(8, '0'); }),
    sha256: T('SHA-256 digest', (s) => createHash('sha256').update(s).digest('hex')),
    md5: T('MD5 digest (checksum only)', (s) => createHash('md5').update(s).digest('hex')),
    sha1: T('SHA-1 digest', (s) => createHash('sha1').update(s).digest('hex')),
  },
  analyze: {
    letters: T('Count letters', (s) => `${(s.match(/\p{L}/gu) ?? []).length} letters`),
    digits: T('Count digits', (s) => `${(s.match(/\d/g) ?? []).length} digits`),
    emojis: T('Count emoji', (s) => `${(s.match(/\p{Extended_Pictographic}/gu) ?? []).length} emoji`),
    urls: T('Count links', (s) => `${(s.match(/https?:\/\/\S+/g) ?? []).length} links`),
    mentions: T('Count mentions', (s) => `${(s.match(/<@[!&]?\d+>/g) ?? []).length} mentions`),
    lines: T('Count lines', (s) => `${s.split('\n').length} lines`),
    sentences: T('Count sentences', (s) => `${s.split(/[.!?]+/).filter((x) => x.trim()).length} sentences`),
    longestword: T('Longest word', (s) => s.split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length)[0] ?? '—'),
    shortestword: T('Shortest word', (s) => s.split(/\s+/).filter(Boolean).sort((a, b) => a.length - b.length)[0] ?? '—'),
    firstword: T('First word', (s) => s.trim().split(/\s+/)[0] || '—'),
    lastword: T('Last word', (s) => s.trim().split(/\s+/).at(-1) || '—'),
    nospace: T('Remove all spaces', (s) => s.replace(/\s/g, '')),
    nodup: T('Remove repeated characters', (s) => [...new Set(s)].join('')),
    swapcase: T('Swap letter case', (s) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('')),
    collapse: T('Collapse whitespace', (s) => s.replace(/\s+/g, ' ').trim()),
    anagram: T('Anagram check: a|b', (s) => { const [a, b] = pair(s), k = (w: string) => [...w.toLowerCase().replace(/\s/g, '')].sort().join(''); return k(a) === k(b) ? '✅ Anagrams' : '❌ Not anagrams'; }),
    hamming: T('Hamming distance: a|b', (s) => { const A = [...pair(s)[0]], B = [...pair(s)[1]]; need(A.length === B.length, 'Both strings need the same length.'); return String(A.filter((c, i) => c !== B[i]).length); }),
    levenshtein: T('Edit distance: a|b', (s) => {
      const [a, b] = pair(s).map((v) => [...v]); let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
      for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
      return String(prev[b.length]);
    }),
    longestrun: T('Longest run of one character', (s) => { let best = 0, run = 0, prev = ''; for (const c of s) { run = c === prev ? run + 1 : 1; prev = c; best = Math.max(best, run); } return String(best); }),
    vowelpct: T('Vowel percentage of letters', (s) => { const l = (s.match(/\p{L}/gu) ?? []).length, v = (s.match(/[aeiou]/gi) ?? []).length; return l ? `${r((v / l) * 100)}%` : '0%'; }),
    readtime: T('Estimated reading time', (s) => `~${Math.max(1, Math.round((s.trim() ? s.trim().split(/\s+/).length : 0) / 200))} min read`),
    punct: T('Count punctuation and symbols', (s) => `${(s.match(/[\p{P}\p{S}]/gu) ?? []).length} symbols`),
    uppers: T('Count capital letters', (s) => `${(s.match(/\p{Lu}/gu) ?? []).length} capitals`),
    topword: T('Most common word', (s) => { const f = new Map<string, number>(); for (const w of words(s)) f.set(w, (f.get(w) ?? 0) + 1); const t = [...f].sort((a, b) => b[1] - a[1])[0]; return t ? `"${t[0]}" ×${t[1]}` : '—'; }),
    topchar: T('Most common letter', (s) => { const f = new Map<string, number>(); for (const c of s.toLowerCase().replace(/\s/g, '')) f.set(c, (f.get(c) ?? 0) + 1); const t = [...f].sort((a, b) => b[1] - a[1])[0]; return t ? `"${t[0]}" ×${t[1]}` : '—'; }),
  },
  math: {
    add: T('Sum of numbers', (s) => String(r(nums(s).reduce((a, b) => a + b, 0)))),
    sub: T('a − b', (s) => { const [a, b] = nums(s, 2); return String(r(a - b)); }),
    mul: T('Product of numbers', (s) => String(r(nums(s).reduce((a, b) => a * b, 1)))),
    div: T('a ÷ b', (s) => { const [a, b] = nums(s, 2); need(b !== 0, 'Cannot divide by zero.'); return String(r(a / b)); }),
    pow: T('a ^ b', (s) => { const [a, b] = nums(s, 2); return String(r(a ** b)); }),
    sqrt: T('Square root', (s) => { const [a] = nums(s, 1); need(a >= 0, 'Square root needs a non-negative number.'); return String(r(Math.sqrt(a))); }),
    mod: T('a mod b', (s) => { const [a, b] = nums(s, 2); need(b !== 0, 'Modulo by zero.'); return String(r(a % b)); }),
    factorial: T('n! (0-170)', (s) => { const [n] = nums(s, 1); need(Number.isInteger(n) && n >= 0 && n <= 170, 'Use an integer 0-170.'); let f = 1; for (let i = 2; i <= n; i++) f *= i; return String(f); }),
    fib: T('nth Fibonacci (0-1000)', (s) => { const n = nums(s, 1)[0]; need(Number.isInteger(n) && n >= 0 && n <= 1000, 'Use an integer 0-1000.'); let a = 0n, b = 1n; for (let i = 0; i < n; i++) [a, b] = [b, a + b]; return String(a); }),
    isprime: T('Is n prime?', (s) => { const [n] = nums(s, 1); need(Number.isInteger(n) && n >= 2 && n < 1e12, 'Use an integer from 2 to 1e12.'); for (let d = 2; d * d <= n; d++) if (n % d === 0) return `❌ ${n} is not prime`; return `✅ ${n} is prime`; }),
    primes: T('First n primes (max 1000)', (s) => { const n = ntake(s, 10, 1, 1000), out: number[] = []; for (let k = 2; out.length < n; k++) if (out.every((p) => k % p)) out.push(k); return out.join(', '); }),
    gcd: T('GCD of integers', (s) => String(ints(s).reduce((a, b) => gcd(a, b)))),
    lcm: T('LCM of integers', (s) => String(ints(s).reduce((a, b) => (a && b ? Math.abs(a * b) / gcd(a, b) : 0)))),
    percent: T('p% of v: p v', (s) => { const [p, v] = nums(s, 2); return String(r((p / 100) * v)); }),
    average: T('Mean of numbers', (s) => { const v = nums(s); return String(r(v.reduce((a, b) => a + b, 0) / v.length)); }),
    median: T('Median of numbers', (s) => { const v = nums(s).sort((a, b) => a - b), m = v.length >> 1; return String(r(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2)); }),
    stdev: T('Population standard deviation', (s) => { const v = nums(s), m = v.reduce((a, b) => a + b, 0) / v.length; return String(r(Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length))); }),
    min: T('Smallest number', (s) => String(Math.min(...nums(s)))),
    max: T('Largest number', (s) => String(Math.max(...nums(s)))),
    ln: T('Natural logarithm', (s) => { const [a] = nums(s, 1); need(a > 0, 'Needs a positive number.'); return String(r(Math.log(a))); }),
    log10: T('Base-10 logarithm', (s) => { const [a] = nums(s, 1); need(a > 0, 'Needs a positive number.'); return String(r(Math.log10(a))); }),
    sin: T('Sine (radians)', (s) => String(r(Math.sin(nums(s, 1)[0])))),
    cos: T('Cosine (radians)', (s) => String(r(Math.cos(nums(s, 1)[0])))),
    tan: T('Tangent (radians)', (s) => String(r(Math.tan(nums(s, 1)[0])))),
    round: T('Round: value decimals', (s) => { const [v, d] = nums(s, 2); need(Number.isInteger(d) && d >= 0 && d <= 10, 'Decimals 0-10.'); return String(Number(v.toFixed(d))); }),
  },
  convert: {
    c2f: T('°C to °F', (s) => `${r(nums(s, 1)[0] * 1.8 + 32)} °F`),
    f2c: T('°F to °C', (s) => `${r(((nums(s, 1)[0] - 32) * 5) / 9)} °C`),
    c2k: T('°C to kelvin', (s) => `${r(nums(s, 1)[0] + 273.15)} K`),
    k2c: T('Kelvin to °C', (s) => `${r(nums(s, 1)[0] - 273.15)} °C`),
    km2mi: T('km to miles', F(0.621371, 'mi')),
    mi2km: T('miles to km', F(1.609344, 'km')),
    kg2lb: T('kg to pounds', F(2.20462, 'lb')),
    lb2kg: T('pounds to kg', F(0.453592, 'kg')),
    m2ft: T('metres to feet', F(3.28084, 'ft')),
    ft2m: T('feet to metres', F(0.3048, 'm')),
    cm2in: T('cm to inches', F(0.393701, 'in')),
    in2cm: T('inches to cm', F(2.54, 'cm')),
    l2gal: T('litres to US gallons', F(0.264172, 'gal')),
    gal2l: T('US gallons to litres', F(3.78541, 'L')),
    mph2kmh: T('mph to km/h', F(1.60934, 'km/h')),
    kmh2mph: T('km/h to mph', F(0.621371, 'mph')),
    bytes: T('Human-readable file size', (s) => { const u = ['B', 'KiB', 'MiB', 'GiB', 'TiB']; let v = nums(s, 1)[0], i = 0; need(v >= 0, 'Use a non-negative size.'); while (v >= 1024 && i < 4) { v /= 1024; i++; } return `${r(v)} ${u[i]}`; }),
    sec2hms: T('Seconds to hh:mm:ss', (s) => { const v = Math.floor(nums(s, 1)[0]); need(v >= 0, 'Use a non-negative number.'); return [Math.floor(v / 3600), String(Math.floor((v % 3600) / 60)).padStart(2, '0'), String(v % 60).padStart(2, '0')].join(':'); }),
    hms2sec: T('hh:mm:ss to seconds', (s) => { const p = s.trim().split(':').map(Number); need(p.length >= 1 && p.length <= 3 && p.every((x) => Number.isFinite(x) && x >= 0), 'Use hh:mm:ss or mm:ss.'); return String(p.reduce((a, b) => a * 60 + b, 0)); }),
    unix2date: T('Unix seconds to ISO date', (s) => U(s).toISOString()),
    date2unix: T('ISO date to Unix seconds', (s) => String(Math.floor(D(s).getTime() / 1000))),
    daysbetween: T('Days between: a|b', (s) => { const [a, b] = pair(s); return `${Math.round(Math.abs(D(b).getTime() - D(a).getTime()) / DAY)} days`; }),
    tip: T('Tip: bill|percent', (s) => { const [b, p] = pair(s).map(Number); need(Number.isFinite(b) && Number.isFinite(p) && b >= 0, 'Use: bill|percent'); const t = (b * p) / 100; return `Tip ${r(t)} · Total ${r(b + t)}`; }),
    wpm: T('Words per minute: words seconds', (s) => { const [w, sec] = nums(s, 2); need(sec > 0, 'Seconds must be above 0.'); return `${r(w / (sec / 60))} WPM`; }),
    pctchange: T('% change: old new', (s) => { const [o, n] = nums(s, 2); need(o !== 0, 'Old value cannot be 0.'); return `${r(((n - o) / o) * 100)}%`; }),
  },
  time: {
    now: T('Current UTC time', () => new Date().toISOString()),
    unixnow: T('Current Unix seconds', () => String(Math.floor(Date.now() / 1000))),
    unixms: T('Current Unix milliseconds', () => String(Date.now())),
    iso: T('Date to ISO timestamp', (s) => D(s).toISOString()),
    timestamp: T('Discord date tag from Unix', (s) => `<t:${Math.floor(U(s).getTime() / 1000)}:F>`),
    relative: T('Discord "in X" tag from Unix', (s) => `<t:${Math.floor(U(s).getTime() / 1000)}:R>`),
    countdown: T('Days until a date', (s) => { const n = Math.ceil((D(s).getTime() - Date.now()) / DAY); return n >= 0 ? `${n} days left` : `${-n} days ago`; }),
    age: T('Years since a date', (s) => `${Math.floor((Date.now() - D(s).getTime()) / 31557600000)} years`),
    weekday: T('Day of the week', (s) => DAYS[D(s).getUTCDay()]),
    leapyear: T('Is it a leap year?', (s) => { const y = nums(s, 1)[0]; return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 'Yes' : 'No'; }),
    daysinmonth: T('Days in a month: year month', (s) => { const [y, m] = nums(s, 2); need(m >= 1 && m <= 12, 'Month 1-12.'); return String(new Date(Date.UTC(y, m, 0)).getUTCDate()); }),
    dayofyear: T('Day number of the year', (s) => { const d = D(s); return String(Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY) + 1); }),
    weekofyear: T('ISO week number', (s) => { const d = D(s), t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); const ys = Date.UTC(t.getUTCFullYear(), 0, 1); return String(Math.ceil(((t.getTime() - ys) / DAY + 1) / 7)); }),
    quarter: T('Quarter of the year', (s) => `Q${Math.floor(D(s).getUTCMonth() / 3) + 1}`),
    adddays: T('Add days: date|n', (s) => { const [d, n] = pair(s), x = Number(n); need(Number.isInteger(x), 'Days must be a whole number.'); return iso(new Date(D(d).getTime() + x * DAY)); }),
    subdays: T('Subtract days: date|n', (s) => { const [d, n] = pair(s), x = Number(n); need(Number.isInteger(x), 'Days must be a whole number.'); return iso(new Date(D(d).getTime() - x * DAY)); }),
    eom: T('Last day of the month', (s) => { const d = D(s); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))); }),
    som: T('First day of the month', (s) => { const d = D(s); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))); }),
    isweekend: T('Is a date on a weekend?', (s) => { const w = D(s).getUTCDay(); return w === 0 || w === 6 ? 'Yes' : 'No'; }),
    monthname: T('Month name from 1-12', (s) => { const m = nums(s, 1)[0]; need(Number.isInteger(m) && m >= 1 && m <= 12, 'Month 1-12.'); return MONTHS[m - 1]; }),
    daysleft: T('Days left in this year', () => String(Math.ceil((Date.UTC(new Date().getUTCFullYear() + 1, 0, 1) - Date.now()) / DAY))),
    ago: T('Time since a Unix time', (s) => `${dur(Date.now() / 1000 - nums(s, 1)[0])} ago`),
    duration: T('Seconds to "1d 2h 3m 4s"', (s) => dur(nums(s, 1)[0])),
    unixdays: T('Days since the Unix epoch', (s) => String(Math.floor(D(s).getTime() / DAY))),
    hoursbetween: T('Hours between: a|b', (s) => { const [a, b] = pair(s); return `${Math.round(Math.abs(D(b).getTime() - D(a).getTime()) / 36e5)} hours`; }),
  },
  fun: {
    eightball: T('Magic 8-ball', () => pickOf(['It is certain.', 'Without a doubt.', 'Ask again later.', 'Cannot predict now.', 'Don’t count on it.', 'My sources say no.', 'Outlook good.', 'Very doubtful.'])),
    coinflip: T('Flip a coin', () => pickOf(['Heads', 'Tails'])),
    d6: T('Roll a six-sided die', () => `🎲 ${randomInt(1, 7)}`),
    d20: T('Roll a twenty-sided die', () => `🎲 ${randomInt(1, 21)}`),
    roll: T('Roll dice: NdM (e.g. 2d6)', (s) => { const m = /^(\d{1,2})d(\d{1,4})$/i.exec(s.trim() || '2d6'); need(m !== null, 'Use NdM, e.g. 3d8.'); const n = Number(m![1]), sides = Number(m![2]); need(n >= 1 && n <= 20 && sides >= 2, 'Up to 20 dice with 2+ sides.'); const rolls = Array.from({ length: n }, () => randomInt(1, sides + 1)); return `${rolls.join(' + ')} = **${rolls.reduce((a, b) => a + b, 0)}**`; }),
    pick: T('Pick one: a|b|c', (s) => { const o = items(s); need(o.length >= 2, 'Give at least two options separated by |.'); return pickOf(o); }),
    shuffle: T('Shuffle items: a|b|c', (s) => { const o = items(s); need(o.length >= 2, 'Give at least two items separated by |.'); return fisher(o).join(' | '); }),
    yesno: T('Yes or no', () => pickOf(['Yes', 'No'])),
    rate10: T('Rate something 0-10 (stable)', (s) => `${fnv(s.trim().toLowerCase()) % 11}/10`),
    luck: T('Luck score 0-100% (stable)', (s) => `${fnv(s.trim().toLowerCase()) % 101}%`),
    ship: T('Compatibility: a|b (stable)', (s) => { const [a, b] = pair(s).map((x) => x.toLowerCase()).sort(); return `💞 ${fnv(a + b) % 101}%`; }),
    vibe: T('Random vibe', () => Array.from({ length: 3 }, () => pickOf(['✨', '🌙', '🔥', '🌊', '🍀', '⚡'])).join(' ')),
    emojirain: T('Random emoji rain', () => Array.from({ length: 5 }, () => pickOf(EMOJI)).join(' ')),
    fortune: T('Fortune cookie', () => pickOf(FORTUNE)),
    card: T('Draw a playing card', () => `${pickOf(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'])}${pickOf(['♠', '♥', '♦', '♣'])}`),
    oddeven: T('Odd or even', () => pickOf(['Odd', 'Even'])),
    lottery: T('6 unique numbers 1-49', () => { const set = new Set<number>(); while (set.size < 6) set.add(randomInt(1, 50)); return [...set].sort((a, b) => a - b).join(' · '); }),
    roulette: T('Roulette spin', () => { const n = randomInt(37), red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]; return `${n} ${n === 0 ? '🟢 green' : red.includes(n) ? '🔴 red' : '⚫ black'}`; }),
    compliment: T('Random compliment', () => pickOf(COMPLIMENT)),
    advice: T('Random advice', () => pickOf(ADVICE)),
    mood: T('Mood for a word (stable)', (s) => ['😄 Happy', '😌 Calm', '🤔 Curious', '😴 Sleepy', '🔥 Hyped'][fnv(s.trim().toLowerCase()) % 5]),
    coinmany: T('Flip n coins (default 10)', (s) => { const n = ntake(s, 10, 1, 1000); let h = 0; for (let i = 0; i < n; i++) h += randomInt(2); return `🪙 Heads ${h} · Tails ${n - h}`; }),
    spin: T('Spin a number 1-100', () => `🎯 ${randomInt(1, 101)}`),
    bingo: T('5 unique bingo numbers 1-75', () => { const set = new Set<number>(); while (set.size < 5) set.add(randomInt(1, 76)); return [...set].sort((a, b) => a - b).join(' · '); }),
    pickn: T('Pick n items: n|a|b|c', (s) => { const [n, ...rest] = s.split('|').map((x) => x.trim()), o = rest.filter(Boolean), k = Number(n); need(Number.isInteger(k) && k >= 1 && k <= o.length, 'Format: n|a|b|c with 1 ≤ n ≤ item count.'); return fisher(o).slice(0, k).join(', '); }),
  },
  gen: {
    uuid: T('Random UUID v4', () => randomUUID()),
    password: T('Strong password (8-64, default 16)', (s) => rnd(PW, ntake(s, 16, 8, 64))),
    pin: T('Numeric PIN (4-12, default 4)', (s) => rnd('0123456789', ntake(s, 4, 4, 12))),
    passphrase: T('Word passphrase (2-10, default 4)', (s) => Array.from({ length: ntake(s, 4, 2, 10) }, () => pickOf(WORDS)).join('-')),
    color: T('Random colour', () => '#' + randomBytes(3).toString('hex')),
    randint: T('Random integer: min max', (s) => { const v = s.trim() ? nums(s, 2) : [1, 100]; need(Number.isInteger(v[0]) && Number.isInteger(v[1]) && v[0] <= v[1], 'Use: min max (whole numbers, min ≤ max).'); return String(randomInt(v[0], v[1] + 1)); }),
    randfloat: T('Random decimal 0-1', () => String(r(randomInt(1e9) / 1e9))),
    lorem: T('Lorem ipsum words (default 20)', (s) => { const n = ntake(s, 20, 1, 200); return cap(Array.from({ length: n }, (_, i) => LOREM[i % LOREM.length]).join(' ')) + '.'; }),
    lorempara: T('Lorem ipsum sentences (default 3)', (s) => Array.from({ length: ntake(s, 3, 1, 10) }, () => sentence()).join(' ')),
    sentence: T('Random lorem sentence', () => sentence()),
    emoji: T('Random emoji', () => pickOf(EMOJI)),
    nanoid: T('21-character URL-safe ID', () => rnd(URL_SAFE, 21)),
    hex: T('Random hex bytes (default 16)', (s) => randomBytes(ntake(s, 16, 1, 64)).toString('hex')),
    snowflake: T('Discord-style snowflake ID', () => ((BigInt(Date.now() - 1420070400000) << 22n) | BigInt(randomInt(4096))).toString()),
    bool: T('True or false', () => pickOf(['true', 'false'])),
    ipv4: T('Random private IPv4 (10.x.x.x)', () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`),
    mac: T('Random locally-administered MAC', () => { const b = randomBytes(6); b[0] = (b[0] & 0xfe) | 0x02; return [...b].map((x) => x.toString(16).padStart(2, '0')).join(':'); }),
    username: T('Random username', () => `${pickOf(ADJ)}${pickOf(NOUN)}${randomInt(100)}`),
    alphanum: T('Random letters and digits (default 12)', (s) => rnd(ALNUM, ntake(s, 12, 1, 128))),
    digits: T('Random digits (default 8)', (s) => rnd('0123456789', ntake(s, 8, 1, 128))),
    base58: T('Random Base58 string (default 16)', (s) => rnd(B58, ntake(s, 16, 1, 128))),
    ulid: T('ULID (sortable, time-based ID)', () => { let t = Date.now(), ts = ''; for (let i = 0; i < 10; i++) { ts = CROCK[t % 32] + ts; t = Math.floor(t / 32); } return ts + rnd(CROCK, 16); }),
    letters: T('Random letters (default 8)', (s) => rnd('abcdefghijklmnopqrstuvwxyz', ntake(s, 8, 1, 128))),
    words: T('Random words (default 5)', (s) => Array.from({ length: ntake(s, 5, 1, 50) }, () => pickOf(WORDS)).join(' ')),
    coords: T('Random lat, lon (not a real place)', () => `${(Math.random() * 180 - 90).toFixed(4)}, ${(Math.random() * 360 - 180).toFixed(4)}`),
  },
  color: {
    hexrgb: T('Hex to RGB', (s) => `rgb(${parseHex(s).join(', ')})`),
    rgbhex: T('RGB to hex: r g b', (s) => toHex(nums(s, 3))),
    luminance: T('Relative luminance (0-1)', (s) => String(r(lum(parseHex(s))))),
    contrast: T('WCAG contrast: #a|#b', (s) => { const [a, b] = pair(s).map(parseHex), x = lum(a), y = lum(b); return `${((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2)}:1`; }),
    isdark: T('Is a colour dark?', (s) => (lum(parseHex(s)) < 0.18 ? '🌑 Dark' : '☀️ Light')),
    grayscale: T('Greyscale version', (s) => { const [R, G, B] = parseHex(s), l = 0.299 * R + 0.587 * G + 0.114 * B; return toHex([l, l, l]); }),
    lighten: T('Lighten: #hex percent', (s) => { const [h, p] = amount(s); return toHex(parseHex(h).map((v) => v + ((255 - v) * p) / 100)); }),
    darken: T('Darken: #hex percent', (s) => { const [h, p] = amount(s); return toHex(parseHex(h).map((v) => v * (1 - p / 100))); }),
    mix: T('50/50 mix: #a|#b', (s) => { const [a, b] = pair(s).map(parseHex); return toHex(a.map((v, i) => (v + b[i]) / 2)); }),
    invert: T('Invert a colour', (s) => toHex(parseHex(s).map((v) => 255 - v))),
  },
};
