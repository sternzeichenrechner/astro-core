// Birth chart assembly: local birth data -> UTC (historical offsets) -> positions, angles, houses.

import { ALL_BODIES, type BodyId, type BodyPosition, bodyPosition, longitude } from './ephemeris.ts';
import { type Angles, type HouseResult, type HouseSystem, anglesAt, houseOf, housesFromAngles } from './houses.ts';
import { type LocalResolution, type ResolvedCandidate, formatOffset, resolveLocalTime, tzDataVersion } from './time/tz.ts';
import { type Sign, angleDiff, signIndex, signOf, SIGNS } from './zodiac.ts';

export interface BirthPlace {
  lat: number;
  /** east positive */
  lon: number;
  /** IANA zone id, e.g. from the geocoder */
  tz: string;
  /** ISO country code (e.g. "DE"); enables regional history such as West Germany 1945 */
  country?: string;
  /** GeoNames admin1 code (e.g. "02" for Bavaria) */
  admin1?: string;
  name?: string;
}

export interface BirthInput {
  year: number;
  /** 1..12 */
  month: number;
  day: number;
  /** null or undefined: birth time unknown */
  time?: { hour: number; minute: number; second?: number } | null;
  place: BirthPlace;
  houseSystem?: HouseSystem;
  polarFallback?: 'porphyry' | 'equal' | 'whole-sign';
  /** which reading to use when the wall time occurred twice (DST end). Default 'earlier'. */
  prefer?: 'earlier' | 'later';
  /** user-confirmed UTC offset in seconds; overrides the tz database */
  utcOffsetOverrideSec?: number;
  bodies?: readonly BodyId[];
}

export interface UtcOffsetInfo {
  seconds: number;
  /** "+02:00" */
  label: string;
  abbr: string;
  isDst: boolean;
  source: 'tzdb' | 'lmt' | 'override';
  /** zone actually used (may be a derived regional zone such as Europe/Berlin~West) */
  zone: string;
  tzVersion: string;
}

export interface DayRange {
  /** sign at 00:00 local */
  start: Sign;
  /** sign at 24:00 local */
  end: Sign;
  /** all signs touched during the day, in order */
  signs: Sign[];
  /** UTC instants of sign changes during the day */
  ingressesUtcMs: number[];
}

export interface ChartBody extends BodyPosition {
  /** house number 1..12 when the birth time is known */
  house?: number;
  /** only when the birth time is unknown: sign range over the birth day */
  dayRange?: DayRange;
}

export interface Chart {
  timeKnown: boolean;
  /** instant used for positions (local noon when the time is unknown) */
  utcMs: number;
  utcIso: string;
  utcOffset: UtcOffsetInfo;
  /** DST status of the wall time; 'ambiguous' and 'nonexistent' should be confirmed by the user */
  timeStatus: LocalResolution['status'] | 'override';
  /** alternative readings when timeStatus is ambiguous or nonexistent */
  alternatives: { utcMs: number; offsetLabel: string; abbr: string }[];
  bodies: ChartBody[];
  /** null when the birth time is unknown */
  angles: Angles | null;
  houses: HouseResult | null;
  /** machine-readable notes for UI copy */
  notes: ChartNote[];
}

export type ChartNote =
  | 'time-unknown'
  | 'dst-ambiguous'
  | 'dst-nonexistent'
  | 'local-mean-time'
  | 'polar-house-fallback'
  | 'offset-overridden'
  | 'germany-1945-1949'
  | 'changeover-day';

/** GeoNames admin1 codes of the later DDR states and Berlin (Soviet zone rules in 1945). */
const DE_EAST_ADMIN1 = new Set(['11', '12', '13', '14', '15', '16']);

/**
 * Zone to use for a birthplace. Western German states map to the derived zone
 * Europe/Berlin~West, which differs from Europe/Berlin only in 1945.
 */
export function zoneForPlace(p: Pick<BirthPlace, 'tz' | 'country' | 'admin1'>): string {
  if (p.tz === 'Europe/Berlin' && p.country === 'DE' && p.admin1 && !DE_EAST_ADMIN1.has(p.admin1)) return 'Europe/Berlin~West';
  return p.tz;
}

export interface ResolvedBirthTime {
  utcMs: number;
  offset: UtcOffsetInfo;
  status: Chart['timeStatus'];
  alternatives: Chart['alternatives'];
}

export function resolveBirthTime(input: BirthInput, hour: number, minute: number, second = 0): ResolvedBirthTime {
  const zone = zoneForPlace(input.place);
  if (input.utcOffsetOverrideSec !== undefined) {
    const off = input.utcOffsetOverrideSec;
    const local = Date.UTC(input.year, input.month - 1, input.day, hour, minute, second);
    // Date.UTC maps years 0..99 to 1900+; birth years are far outside that range.
    return {
      utcMs: local - off * 1000,
      offset: { seconds: off, label: formatOffset(off), abbr: '', isDst: false, source: 'override', zone, tzVersion: tzDataVersion() },
      status: 'override',
      alternatives: [],
    };
  }
  const r = resolveLocalTime(zone, { year: input.year, month: input.month, day: input.day, hour, minute, second }, { lon: input.place.lon, prefer: input.prefer });
  const c: ResolvedCandidate = r.result;
  return {
    utcMs: c.utcMs,
    offset: { seconds: c.offsetSec, label: formatOffset(c.offsetSec), abbr: c.abbr, isDst: c.isDst, source: c.lmt ? 'lmt' : 'tzdb', zone, tzVersion: tzDataVersion() },
    status: r.status,
    alternatives: r.status === 'ok' ? [] : r.candidates.map((x) => ({ utcMs: x.utcMs, offsetLabel: formatOffset(x.offsetSec), abbr: x.abbr })),
  };
}

/** Finds the instant in [a, b] (ms) where the sign of `id` changes, by bisection to 1 second. */
function bisectIngress(id: BodyId, a: number, b: number): number {
  const sa = signIndex(longitude(id, a));
  let lo = a;
  let hi = b;
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2;
    if (signIndex(longitude(id, mid)) === sa) lo = mid;
    else hi = mid;
  }
  return Math.round(hi);
}

/** Sign range of a body over [startMs, endMs], sampled hourly (the Moon needs about 2.5 days per sign). */
export function signRange(id: BodyId, startMs: number, endMs: number): DayRange {
  const step = 3600_000;
  const signs: Sign[] = [];
  const ingresses: number[] = [];
  let prevT = startMs;
  let prev = signIndex(longitude(id, startMs));
  signs.push(SIGNS[prev]!);
  for (let t = startMs + step; ; t += step) {
    const tt = Math.min(t, endMs);
    const cur = signIndex(longitude(id, tt));
    if (cur !== prev) {
      ingresses.push(bisectIngress(id, prevT, tt));
      signs.push(SIGNS[cur]!);
      prev = cur;
    }
    prevT = tt;
    if (tt >= endMs) break;
  }
  return { start: signs[0]!, end: signs[signs.length - 1]!, signs, ingressesUtcMs: ingresses };
}

export function computeChart(input: BirthInput): Chart {
  const bodiesWanted = input.bodies ?? ALL_BODIES;
  const notes: ChartNote[] = [];
  const timeKnown = !!input.time;
  const t = input.time ?? { hour: 12, minute: 0, second: 0 };
  const res = resolveBirthTime(input, t.hour, t.minute, t.second ?? 0);
  if (!timeKnown) notes.push('time-unknown');
  if (res.status === 'ambiguous') notes.push('dst-ambiguous');
  if (res.status === 'nonexistent') notes.push('dst-nonexistent');
  if (res.status === 'override') notes.push('offset-overridden');
  if (res.offset.source === 'lmt') notes.push('local-mean-time');
  if (input.place.country === 'DE' && input.year >= 1945 && input.year <= 1949) notes.push('germany-1945-1949');

  let dayStart = 0;
  let dayEnd = 0;
  if (!timeKnown) {
    dayStart = resolveBirthTime(input, 0, 0, 0).utcMs;
    dayEnd = resolveBirthTime(input, 23, 59, 59).utcMs + 1000;
  } else {
    // Wall time on a day with a clock change: flag for confirmation UI.
    const a = resolveBirthTime(input, 0, 0, 0).offset.seconds;
    const b = resolveBirthTime(input, 23, 59, 59).offset.seconds;
    if (a !== b) notes.push('changeover-day');
  }

  let angles: Angles | null = null;
  let houses: HouseResult | null = null;
  if (timeKnown) {
    angles = anglesAt(res.utcMs, input.place.lat, input.place.lon);
    houses = housesFromAngles(angles, input.place.lat, { system: input.houseSystem, polarFallback: input.polarFallback });
    if (houses.fallback) notes.push('polar-house-fallback');
  }
  const bodies: ChartBody[] = bodiesWanted.map((id) => {
    const p: ChartBody = bodyPosition(id, res.utcMs);
    if (houses) p.house = houseOf(p.lon, houses.cusps);
    if (!timeKnown) p.dayRange = signRange(id, dayStart, dayEnd);
    return p;
  });
  return {
    timeKnown,
    utcMs: res.utcMs,
    utcIso: new Date(res.utcMs).toISOString(),
    utcOffset: res.offset,
    timeStatus: res.status,
    alternatives: res.alternatives,
    bodies,
    angles,
    houses,
    notes,
  };
}

export interface AscendantShare {
  sign: Sign;
  /** share of the window, 0..1 */
  share: number;
  /** first and last UTC instant (ms) in the window with this rising sign */
  fromUtcMs: number;
  toUtcMs: number;
}

/**
 * Rising sign probabilities for an uncertain birth time window (local wall times on the birth date;
 * end may be past midnight as hour >= 24). Sampled per minute.
 */
export function ascendantDistribution(
  input: Omit<BirthInput, 'time'>,
  from: { hour: number; minute: number },
  to: { hour: number; minute: number },
): AscendantShare[] {
  const a = resolveBirthTime(input as BirthInput, from.hour, from.minute).utcMs;
  const b = resolveBirthTime(input as BirthInput, to.hour, to.minute).utcMs;
  if (b <= a) throw new Error('window end must be after start');
  const counts = new Map<Sign, AscendantShare>();
  let n = 0;
  for (let t = a; t <= b; t += 60_000) {
    const s = signOf(anglesAt(t, input.place.lat, input.place.lon).asc);
    const e = counts.get(s);
    if (e) {
      e.share++;
      e.toUtcMs = t;
    } else counts.set(s, { sign: s, share: 1, fromUtcMs: t, toUtcMs: t });
    n++;
  }
  return [...counts.values()].map((e) => ({ ...e, share: e.share / n })).sort((x, y) => y.share - x.share);
}

export type AspectType = 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition';

export const ASPECT_ANGLE: Record<AspectType, number> = { conjunction: 0, sextile: 60, square: 90, trine: 120, opposition: 180 };

export const ASPECT_DE: Record<AspectType, string> = {
  conjunction: 'Konjunktion',
  sextile: 'Sextil',
  square: 'Quadrat',
  trine: 'Trigon',
  opposition: 'Opposition',
};

/** Default orbs in degrees (common modern values; interpretation choice, not astronomy). */
export const DEFAULT_ORBS: Record<AspectType, number> = { conjunction: 8, sextile: 5, square: 7, trine: 7, opposition: 8 };

export interface Aspect {
  a: string;
  b: string;
  type: AspectType;
  /** deviation from exact, degrees */
  orb: number;
  /** true when the aspect is getting closer (uses speeds) */
  applying?: boolean;
}

/** Major aspects between points. Each point: id, longitude and optional speed (deg/day). */
export function aspects(points: { id: string; lon: number; speed?: number }[], orbs: Record<AspectType, number> = DEFAULT_ORBS): Aspect[] {
  const out: Aspect[] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const p = points[i]!;
      const q = points[j]!;
      const sep = Math.abs(angleDiff(p.lon, q.lon));
      for (const type of Object.keys(ASPECT_ANGLE) as AspectType[]) {
        const orb = Math.abs(sep - ASPECT_ANGLE[type]);
        if (orb <= orbs[type]) {
          let applying: boolean | undefined;
          if (p.speed !== undefined && q.speed !== undefined) {
            const dt = 1 / 24;
            const sep2 = Math.abs(angleDiff(p.lon + p.speed * dt, q.lon + q.speed * dt));
            applying = Math.abs(sep2 - ASPECT_ANGLE[type]) < orb;
          }
          out.push({ a: p.id, b: q.id, type, orb, applying });
        }
      }
    }
  }
  return out.sort((x, y) => x.orb - y.orb);
}
