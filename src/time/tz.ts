// Runtime for the compiled tz data (data/tzdata.json, see NOTICE).
// Never uses Intl: browser and ICU tz data lack backzone.

import { type FinalRules, civilDays, civilFromDays, finalSaveAtYearEnd, finalTransitionsForYear, formatAbbr } from './tzrules.ts';

export interface CompactZone {
  /** types: [utoff seconds, isDst 0/1, abbreviation] */
  t: [number, number, string][];
  /** base-36 deltas of transition instants (seconds), comma separated */
  x: string;
  /** base-36 type index per transition, one char each */
  i: string;
  f?: FinalRules;
  /** last explicitly compiled year when it differs from TzData.finalYear */
  y?: number;
}

export interface TzData {
  version: string;
  finalYear: number;
  zones: Record<string, CompactZone>;
  links: Record<string, string>;
}

export interface ZoneOffset {
  /** total UTC offset in seconds (standard plus DST) */
  offsetSec: number;
  isDst: boolean;
  abbr: string;
}

interface DecodedZone {
  types: ZoneOffset[];
  times: number[];
  idx: number[];
  final?: FinalRules;
  finalYear: number;
  finalCache: Map<number, { utc: number; type: ZoneOffset }[]>;
}

const zonesRaw = new Map<string, CompactZone>();
const linksRaw = new Map<string, string>();
const decoded = new Map<string, DecodedZone>();
let dataVersion = '';
let dataFinalYear = 2037;

/** Registers compiled tz data (full set or a subset of zones). Later calls merge. */
export function registerTzData(data: TzData): void {
  dataVersion = data.version;
  dataFinalYear = data.finalYear;
  for (const [k, v] of Object.entries(data.zones)) {
    zonesRaw.set(k, v);
    decoded.delete(k);
  }
  for (const [k, v] of Object.entries(data.links)) linksRaw.set(k, v);
}

export function tzDataVersion(): string {
  return dataVersion;
}

/** Canonical zone name for a zone or link, or undefined if unknown. */
export function canonicalZone(name: string): string | undefined {
  if (zonesRaw.has(name)) return name;
  const t = linksRaw.get(name);
  return t && zonesRaw.has(t) ? t : undefined;
}

export function hasZone(name: string): boolean {
  return canonicalZone(name) !== undefined;
}

/** Extracts a subset of compiled data, for shipping single zones to a browser. */
export function tzSubset(names: string[]): TzData {
  const zones: Record<string, CompactZone> = {};
  const links: Record<string, string> = {};
  for (const n of names) {
    const c = canonicalZone(n);
    if (!c) continue;
    zones[c] = zonesRaw.get(c)!;
    if (c !== n) links[n] = c;
  }
  return { version: dataVersion, finalYear: dataFinalYear, zones, links };
}

function decode(name: string): DecodedZone {
  const c = canonicalZone(name);
  if (!c) throw new Error(`Unknown time zone: ${name} (tz data not registered?)`);
  const hit = decoded.get(c);
  if (hit) return hit;
  const z = zonesRaw.get(c)!;
  const types = z.t.map(([offsetSec, d, abbr]) => ({ offsetSec, isDst: d === 1, abbr }));
  const times: number[] = [];
  let acc = 0;
  if (z.x) {
    for (const d of z.x.split(',')) {
      acc += parseInt(d, 36);
      times.push(acc);
    }
  }
  const idx = [...z.i].map((ch) => parseInt(ch, 36));
  const dz: DecodedZone = { types, times, idx, final: z.f, finalYear: z.y ?? dataFinalYear, finalCache: new Map() };
  decoded.set(c, dz);
  return dz;
}

function finalYearTransitions(z: DecodedZone, year: number): { utc: number; type: ZoneOffset }[] {
  const fr = z.final!;
  let hit = z.finalCache.get(year);
  if (hit) return hit;
  const prev = finalSaveAtYearEnd(fr, year - 1);
  hit = finalTransitionsForYear(fr, year, prev.save).map((t) => {
    const off = fr.std + t.save;
    return { utc: t.utc, type: { offsetSec: off, isDst: t.save !== 0, abbr: formatAbbr(fr.format, t.letter, t.save !== 0, off) } };
  });
  z.finalCache.set(year, hit);
  return hit;
}

/** Offset in effect at a UTC instant (seconds since 1970). */
export function offsetAtUtc(zone: string, utcSec: number): ZoneOffset {
  const z = decode(zone);
  const endExplicit = civilDays(z.finalYear + 1, 0, 1) * 86400;
  if (z.final && utcSec >= endExplicit) {
    const year = civilFromDays(Math.floor(utcSec / 86400))[0];
    // Look at this year and the previous one (instant may precede the first rule of the year).
    for (let y = year; y >= year - 1; y--) {
      if (y <= z.finalYear) break;
      const tr = finalYearTransitions(z, y);
      for (let k = tr.length - 1; k >= 0; k--) if (tr[k]!.utc <= utcSec) return tr[k]!.type;
    }
  }
  // Binary search last transition <= utcSec.
  let lo = 0;
  let hi = z.times.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (z.times[mid]! <= utcSec) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? z.types[0]! : z.types[z.idx[found]!]!;
}

/** Transition instants in [fromSec, toSec] (UTC seconds). */
export function transitionsBetween(zone: string, fromSec: number, toSec: number): { utc: number; type: ZoneOffset }[] {
  const z = decode(zone);
  const out: { utc: number; type: ZoneOffset }[] = [];
  for (let k = 0; k < z.times.length; k++) {
    const t = z.times[k]!;
    if (t >= fromSec && t <= toSec) out.push({ utc: t, type: z.types[z.idx[k]!]! });
  }
  if (z.final) {
    const y0 = Math.max(civilFromDays(Math.floor(fromSec / 86400))[0], z.finalYear + 1);
    const y1 = civilFromDays(Math.floor(toSec / 86400))[0];
    for (let y = y0; y <= y1; y++) for (const t of finalYearTransitions(z, y)) if (t.utc >= fromSec && t.utc <= toSec) out.push(t);
  }
  return out;
}

export interface LocalDateTime {
  year: number;
  /** 1..12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second?: number;
}

export interface ResolvedCandidate {
  /** UTC instant in milliseconds since 1970 */
  utcMs: number;
  offsetSec: number;
  isDst: boolean;
  abbr: string;
  /** true when the offset is local mean time of the birthplace (before standard time) */
  lmt: boolean;
}

export type LocalResolution =
  | { status: 'ok'; result: ResolvedCandidate; candidates: [ResolvedCandidate] }
  /** wall time occurred twice (clocks set back); candidates are earlier then later */
  | { status: 'ambiguous'; result: ResolvedCandidate; candidates: ResolvedCandidate[] }
  /** wall time skipped (clocks set forward); result applies the offset before the gap */
  | { status: 'nonexistent'; result: ResolvedCandidate; candidates: ResolvedCandidate[] };

export interface ResolveOptions {
  /** Longitude east positive. Enables local mean time before standard time (LMT rows). */
  lon?: number;
  /** Choice for ambiguous wall times. Default 'earlier' (the DST reading). */
  prefer?: 'earlier' | 'later';
}

/** Formats an offset as "+01:00" (seconds appended when non-zero). */
export function formatOffset(sec: number): string {
  const sign = sec < 0 ? '-' : '+';
  const a = Math.abs(Math.round(sec));
  const h = Math.floor(a / 3600);
  const m = Math.floor((a % 3600) / 60);
  const s = a % 60;
  return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${s ? ':' + String(s).padStart(2, '0') : ''}`;
}

/**
 * Converts a local wall-clock time in an IANA zone to UTC using the historical
 * offsets of the compiled tz data. Reports DST gaps and overlaps instead of guessing silently.
 */
export function resolveLocalTime(zone: string, t: LocalDateTime, opts: ResolveOptions = {}): LocalResolution {
  const localSec = civilDays(t.year, t.month - 1, t.day) * 86400 + t.hour * 3600 + t.minute * 60 + (t.second ?? 0);
  const offsets = new Map<number, ZoneOffset>();
  const add = (o: ZoneOffset) => offsets.set(o.offsetSec * 2 + (o.isDst ? 1 : 0), o);
  add(offsetAtUtc(zone, localSec - 36 * 3600));
  add(offsetAtUtc(zone, localSec + 36 * 3600));
  for (const tr of transitionsBetween(zone, localSec - 36 * 3600, localSec + 36 * 3600)) add(tr.type);
  const valid: ResolvedCandidate[] = [];
  for (const o of offsets.values()) {
    const utc = localSec - o.offsetSec;
    const actual = offsetAtUtc(zone, utc);
    if (actual.offsetSec === o.offsetSec && actual.isDst === o.isDst && actual.abbr === o.abbr) {
      valid.push(toCandidate(utc, actual, opts.lon));
    }
  }
  valid.sort((a, b) => a.utcMs - b.utcMs);
  const uniq = valid.filter((v, k) => k === 0 || v.utcMs !== valid[k - 1]!.utcMs);
  if (uniq.length === 1) {
    const c = uniq[0]!;
    // LMT: recompute with the birthplace longitude.
    if (c.lmt && opts.lon !== undefined) {
      const off = Math.round(opts.lon * 240);
      const lmt: ResolvedCandidate = { utcMs: (localSec - off) * 1000, offsetSec: off, isDst: false, abbr: 'LMT', lmt: true };
      return { status: 'ok', result: lmt, candidates: [lmt] };
    }
    return { status: 'ok', result: c, candidates: [c] };
  }
  if (uniq.length > 1) {
    const res = opts.prefer === 'later' ? uniq[uniq.length - 1]! : uniq[0]!;
    return { status: 'ambiguous', result: res, candidates: uniq };
  }
  // Gap: interpret with the offset before the transition (like most software), report both.
  const before = offsetAtUtc(zone, localSec - 36 * 3600);
  const after = offsetAtUtc(zone, localSec + 36 * 3600);
  const c1 = toCandidate(localSec - before.offsetSec, before, opts.lon);
  const c2 = toCandidate(localSec - after.offsetSec, after, opts.lon);
  return { status: 'nonexistent', result: c1, candidates: [c1, c2] };
}

function toCandidate(utcSec: number, o: ZoneOffset, _lon?: number): ResolvedCandidate {
  return { utcMs: utcSec * 1000, offsetSec: o.offsetSec, isDst: o.isDst, abbr: o.abbr, lmt: o.abbr === 'LMT' };
}

/** Local wall-clock fields of a UTC instant in a zone. */
export function utcToLocal(zone: string, utcMs: number): LocalDateTime & { offsetSec: number; isDst: boolean; abbr: string } {
  const sec = Math.floor(utcMs / 1000);
  const o = offsetAtUtc(zone, sec);
  const l = sec + o.offsetSec;
  const days = Math.floor(l / 86400);
  const [y, m, d] = civilFromDays(days);
  const s = l - days * 86400;
  return { year: y, month: m + 1, day: d, hour: Math.floor(s / 3600), minute: Math.floor((s % 3600) / 60), second: s % 60, ...o };
}
