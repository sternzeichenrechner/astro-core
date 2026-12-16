// Shared primitives for IANA tz rule evaluation.
// Used when the data was compiled and by the runtime for years after
// the last explicitly compiled transition. Written from the zic(8) man page
// semantics, no code taken from zic.

export type AtType = 'w' | 's' | 'u';

export type DayRule =
  | { k: 'd'; d: number } // fixed day of month
  | { k: 'l'; w: number } // last weekday of month (w: 0 = Sunday)
  | { k: 'g'; w: number; d: number } // first weekday on or after day d
  | { k: 'e'; w: number; d: number }; // last weekday on or before day d

/** A recurring rule as stored in compiled data (final rules). */
export interface CompiledRule {
  /** month 0..11 */
  m: number;
  on: DayRule;
  /** seconds after local midnight (may exceed 86400 or be negative) */
  at: number;
  t: AtType;
  /** DST save in seconds */
  s: number;
  /** letter for %s in format */
  l: string;
}

export interface FinalRules {
  /** standard offset in seconds */
  std: number;
  format: string;
  rules: CompiledRule[];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function prefixIndex(list: string[], s: string, what: string): number {
  const v = s.toLowerCase();
  const i = list.findIndex((x) => v.length >= 2 && (x.startsWith(v) || v.startsWith(x)));
  if (i < 0) throw new Error(`bad ${what}: ${s}`);
  return i;
}

export function parseMonth(s: string): number {
  return prefixIndex(MONTHS, s, 'month');
}

export function parseWeekday(s: string): number {
  return prefixIndex(DAYS, s, 'weekday');
}

export function parseOn(s: string): DayRule {
  if (/^\d+$/.test(s)) return { k: 'd', d: Number(s) };
  if (s.toLowerCase().startsWith('last')) return { k: 'l', w: parseWeekday(s.slice(4)) };
  let m = s.match(/^([A-Za-z]+)>=(\d+)$/);
  if (m) return { k: 'g', w: parseWeekday(m[1]!), d: Number(m[2]) };
  m = s.match(/^([A-Za-z]+)<=(\d+)$/);
  if (m) return { k: 'e', w: parseWeekday(m[1]!), d: Number(m[2]) };
  throw new Error(`bad ON field: ${s}`);
}

/** Parses "[-]h[:mm[:ss[.frac]]]" or "-" to seconds. */
export function parseHms(s: string): number {
  if (s === '-' || s === '') return 0;
  let sign = 1;
  let v = s;
  if (v.startsWith('-')) {
    sign = -1;
    v = v.slice(1);
  }
  const parts = v.split(':').map(Number);
  const [h = 0, mi = 0, se = 0] = parts;
  return sign * Math.round(h * 3600 + mi * 60 + se);
}

/** Parses an AT/UNTIL time with optional suffix w, s, u, g, z. */
export function parseAt(s: string): { secs: number; t: AtType } {
  const m = s.match(/^(.*?)([wsugz])?$/);
  const body = m?.[1] ?? s;
  const suf = m?.[2];
  const t: AtType = suf === 's' ? 's' : suf === 'u' || suf === 'g' || suf === 'z' ? 'u' : 'w';
  return { secs: parseHms(body), t };
}

/** Robust civil-to-days (Howard Hinnant's algorithm), month 0..11. */
export function civilDays(y: number, m: number, d: number): number {
  const mm = m + 1;
  const yy = mm <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (mm + (mm > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Inverse of civilDays: returns [year, month 0..11, day]. */
export function civilFromDays(z0: number): [number, number, number] {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return [m <= 2 ? y + 1 : y, m - 1, d];
}

function daysInMonth(y: number, m: number): number {
  return civilDays(m === 11 ? y + 1 : y, (m + 1) % 12, 1) - civilDays(y, m, 1);
}

/** Weekday (0 = Sunday) of a day number since 1970-01-01 (a Thursday). */
export function weekday(days: number): number {
  return (((days + 4) % 7) + 7) % 7;
}

/** Resolves a DayRule to a day number since epoch. */
export function ruleDay(y: number, m: number, on: DayRule): number {
  switch (on.k) {
    case 'd':
      return civilDays(y, m, on.d);
    case 'l': {
      const last = civilDays(y, m, daysInMonth(y, m));
      return last - ((weekday(last) - on.w + 7) % 7);
    }
    case 'g': {
      const base = civilDays(y, m, on.d);
      return base + ((on.w - weekday(base) + 7) % 7);
    }
    case 'e': {
      const base = civilDays(y, m, on.d);
      return base - ((weekday(base) - on.w + 7) % 7);
    }
  }
}

/** Expands a format like "CE%sT", "GMT/BST" or "%z". */
export function formatAbbr(format: string, letter: string, isDst: boolean, utoff: number): string {
  if (format.includes('/')) {
    const [a, b] = format.split('/');
    return (isDst ? b : a) ?? format;
  }
  if (format.includes('%z')) {
    const sign = utoff < 0 ? '-' : '+';
    const a = Math.abs(utoff);
    const h = Math.floor(a / 3600);
    const mi = Math.floor((a % 3600) / 60);
    const se = a % 60;
    let z = sign + String(h).padStart(2, '0');
    if (mi || se) z += String(mi).padStart(2, '0');
    if (se) z += String(se).padStart(2, '0');
    return format.replace('%z', z);
  }
  return format.replace('%s', letter === '-' ? '' : letter);
}

/**
 * UTC transition instants (seconds since epoch) of a set of recurring rules in one year,
 * in chronological order. `prevSave` is the save in effect at the start of the year.
 */
export function finalTransitionsForYear(fr: FinalRules, year: number, prevSave: number): { utc: number; save: number; letter: string }[] {
  const local = fr.rules
    .map((r) => ({ r, local: ruleDay(year, r.m, r.on) * 86400 + r.at }))
    .sort((a, b) => a.local - b.local);
  const out: { utc: number; save: number; letter: string }[] = [];
  let save = prevSave;
  for (const { r, local: l } of local) {
    const utc = r.t === 'u' ? l : r.t === 's' ? l - fr.std : l - fr.std - save;
    out.push({ utc, save: r.s, letter: r.l });
    save = r.s;
  }
  return out;
}

/** Save in effect at the end of `year` (the last rule of the year by date). */
export function finalSaveAtYearEnd(fr: FinalRules, year: number): { save: number; letter: string } {
  let best: { local: number; r: CompiledRule } | undefined;
  for (const r of fr.rules) {
    const l = ruleDay(year, r.m, r.on) * 86400 + r.at;
    if (!best || l > best.local) best = { local: l, r };
  }
  return best ? { save: best.r.s, letter: best.r.l } : { save: 0, letter: '' };
}
