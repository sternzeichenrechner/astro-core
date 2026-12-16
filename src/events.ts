// Yearly event tables: moon phases, sign ingresses, stations and retrograde periods, eclipses.
// All instants are UTC milliseconds; format them with utcToLocal(zone, ms) for display.

import {
  Body,
  EclipseKind,
  NextGlobalSolarEclipse,
  NextLocalSolarEclipse,
  NextLunarEclipse,
  NextMoonQuarter,
  Observer,
  SearchGlobalSolarEclipse,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonQuarter,
  SearchRiseSet,
} from 'astronomy-engine';
import { type BodyId, type Planet, longitude, speed } from './ephemeris.ts';
import { type Sign, SIGNS, norm360, signIndex, signOf } from './zodiac.ts';

const DAY = 86_400_000;

function yearBounds(year: number): [number, number] {
  return [Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1)];
}

// ---------------------------------------------------------------- moon phases

export type MoonPhase = 'new' | 'first-quarter' | 'full' | 'last-quarter';
export const MOON_PHASE_DE: Record<MoonPhase, string> = {
  new: 'Neumond',
  'first-quarter': 'Zunehmender Halbmond',
  full: 'Vollmond',
  'last-quarter': 'Abnehmender Halbmond',
};

export interface MoonPhaseEvent {
  phase: MoonPhase;
  utcMs: number;
  /** Moon longitude and sign at the instant */
  moonLon: number;
  sign: Sign;
}

const QUARTERS: MoonPhase[] = ['new', 'first-quarter', 'full', 'last-quarter'];

/** All principal moon phases with start in [fromMs, toMs). Defaults to one calendar year (UTC). */
export function moonPhases(year: number, range?: [number, number]): MoonPhaseEvent[] {
  const [a, b] = range ?? yearBounds(year);
  const out: MoonPhaseEvent[] = [];
  let mq = SearchMoonQuarter(new Date(a - 3_600_000));
  for (;;) {
    const ms = refinePhase(mq.time.date.getTime(), mq.quarter * 90);
    if (ms >= b) return out;
    if (ms >= a) {
      const lon = longitude('moon', ms);
      out.push({ phase: QUARTERS[mq.quarter]!, utcMs: ms, moonLon: lon, sign: signOf(lon) });
    }
    mq = NextMoonQuarter(mq);
  }
}

/**
 * The search in astronomy-engine is up to about a minute off the apparent positions used for charts.
 * Two Newton steps on the apparent elongation remove that.
 */
function refinePhase(ms: number, angle: number): number {
  for (let i = 0; i < 2; i++) {
    const miss = norm360(longitude('moon', ms) - longitude('sun', ms) - angle + 180) - 180;
    ms -= (miss / 12.19) * 86_400_000;
  }
  return Math.round(ms);
}

// ---------------------------------------------------------------- ingresses

export interface IngressEvent {
  body: BodyId;
  utcMs: number;
  /** sign entered */
  sign: Sign;
  /** sign left */
  from: Sign;
  /** true when entering backwards (retrograde) */
  retrograde: boolean;
}

function sampleStep(body: BodyId): number {
  return body === 'moon' ? DAY / 8 : body === 'trueNode' ? DAY / 4 : DAY / 2;
}

function bisect(fn: (t: number) => boolean, lo0: number, hi0: number, tolMs = 1000): number {
  let lo = lo0;
  let hi = hi0;
  const flo = fn(lo);
  while (hi - lo > tolMs) {
    const mid = (lo + hi) / 2;
    if (fn(mid) === flo) lo = mid;
    else hi = mid;
  }
  return Math.round(hi);
}

/** Sign ingresses of one body in [fromMs, toMs). */
export function ingresses(body: BodyId, fromMs: number, toMs: number): IngressEvent[] {
  const step = sampleStep(body);
  const out: IngressEvent[] = [];
  let t0 = fromMs;
  let s0 = signIndex(longitude(body, t0));
  for (let t = fromMs + step; t0 < toMs; t += step) {
    const t1 = Math.min(t, toMs);
    const s1 = signIndex(longitude(body, t1));
    if (s1 !== s0) {
      const at = bisect((x) => signIndex(longitude(body, x)) === s0, t0, t1);
      const forward = (s1 - s0 + 12) % 12 === 1;
      out.push({ body, utcMs: at, sign: SIGNS[s1]!, from: SIGNS[s0]!, retrograde: !forward });
    }
    t0 = t1;
    s0 = s1;
  }
  return out;
}

export function yearIngresses(year: number, bodies: readonly BodyId[] = ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'trueNode']): IngressEvent[] {
  const [a, b] = yearBounds(year);
  return bodies.flatMap((body) => ingresses(body, a, b)).sort((x, y) => x.utcMs - y.utcMs);
}

/** Moon sign changes in a year (about 160), for a Mondkalender. */
export function moonIngresses(year: number): IngressEvent[] {
  const [a, b] = yearBounds(year);
  return ingresses('moon', a, b);
}

// ---------------------------------------------------------------- stations and retrogrades

export type RetroPlanet = Exclude<Planet, 'sun' | 'moon'>;
export const RETRO_PLANETS: RetroPlanet[] = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];

export interface StationEvent {
  body: RetroPlanet;
  utcMs: number;
  /** 'retrograde' = turning retrograde (SR), 'direct' = turning direct (SD) */
  kind: 'retrograde' | 'direct';
  lon: number;
  sign: Sign;
}

export function stations(body: RetroPlanet, fromMs: number, toMs: number): StationEvent[] {
  const step = DAY;
  const out: StationEvent[] = [];
  let t0 = fromMs;
  let v0 = speed(body, t0);
  for (let t = fromMs + step; t0 < toMs; t += step) {
    const t1 = Math.min(t, toMs);
    const v1 = speed(body, t1);
    if (v0 > 0 !== v1 > 0) {
      const at = bisect((x) => speed(body, x) > 0, t0, t1, 60_000);
      const lon = longitude(body, at);
      out.push({ body, utcMs: at, kind: v1 < 0 ? 'retrograde' : 'direct', lon, sign: signOf(lon) });
    }
    t0 = t1;
    v0 = v1;
  }
  return out;
}

export interface RetrogradePeriod {
  body: RetroPlanet;
  /** station retrograde */
  startUtcMs: number;
  /** station direct */
  endUtcMs: number;
  startLon: number;
  endLon: number;
  startSign: Sign;
  endSign: Sign;
}

/** Retrograde periods overlapping the calendar year (periods may start or end outside it). */
export function retrogradePeriods(year: number, bodies: readonly RetroPlanet[] = RETRO_PLANETS): RetrogradePeriod[] {
  const [a, b] = yearBounds(year);
  const out: RetrogradePeriod[] = [];
  for (const body of bodies) {
    // Pluto's retrograde lasts about 5.5 months; search 8 months around the year.
    const st = stations(body, a - 240 * DAY, b + 240 * DAY);
    for (let k = 0; k < st.length - 1; k++) {
      const s = st[k]!;
      const e = st[k + 1]!;
      if (s.kind !== 'retrograde' || e.kind !== 'direct') continue;
      if (e.utcMs < a || s.utcMs >= b) continue;
      out.push({ body, startUtcMs: s.utcMs, endUtcMs: e.utcMs, startLon: s.lon, endLon: e.lon, startSign: s.sign, endSign: e.sign });
    }
  }
  return out.sort((x, y) => x.startUtcMs - y.startUtcMs);
}

// ---------------------------------------------------------------- eclipses

export type SolarEclipseKind = 'partial' | 'annular' | 'total' | 'hybrid';
export type LunarEclipseKind = 'penumbral' | 'partial' | 'total';

const KIND: Record<string, SolarEclipseKind | LunarEclipseKind> = {
  [EclipseKind.Penumbral]: 'penumbral',
  [EclipseKind.Partial]: 'partial',
  [EclipseKind.Annular]: 'annular',
  [EclipseKind.Total]: 'total',
};

export interface SolarEclipseEvent {
  type: 'solar';
  kind: SolarEclipseKind;
  /** instant of greatest eclipse */
  utcMs: number;
  /** Sun longitude and sign at maximum */
  lon: number;
  sign: Sign;
  /** geographic point of greatest eclipse (undefined for partial eclipses) */
  peakLat?: number;
  peakLon?: number;
}

export interface LunarEclipseEvent {
  type: 'lunar';
  kind: LunarEclipseKind;
  utcMs: number;
  /** Moon longitude and sign at maximum */
  lon: number;
  sign: Sign;
  /** semi-durations in minutes (0 when the phase does not occur) */
  sdPenumMin: number;
  sdPartialMin: number;
  sdTotalMin: number;
}

export function eclipses(year: number): (SolarEclipseEvent | LunarEclipseEvent)[] {
  const [a, b] = yearBounds(year);
  const out: (SolarEclipseEvent | LunarEclipseEvent)[] = [];
  for (let e = SearchGlobalSolarEclipse(new Date(a)); e.peak.date.getTime() < b; e = NextGlobalSolarEclipse(e.peak)) {
    const ms = e.peak.date.getTime();
    const lon = longitude('sun', ms);
    out.push({ type: 'solar', kind: KIND[e.kind] as SolarEclipseKind, utcMs: ms, lon, sign: signOf(lon), peakLat: e.latitude, peakLon: e.longitude });
  }
  for (let e = SearchLunarEclipse(new Date(a)); e.peak.date.getTime() < b; e = NextLunarEclipse(e.peak)) {
    const ms = e.peak.date.getTime();
    const lon = longitude('moon', ms);
    out.push({ type: 'lunar', kind: KIND[e.kind] as LunarEclipseKind, utcMs: ms, lon, sign: signOf(lon), sdPenumMin: e.sd_penum, sdPartialMin: e.sd_partial, sdTotalMin: e.sd_total });
  }
  return out.sort((x, y) => x.utcMs - y.utcMs);
}

export interface LocalSolarEclipse {
  kind: SolarEclipseKind;
  /** fraction of the Sun's disc area covered at maximum, 0..1 */
  obscuration: number;
  partialBeginUtcMs: number;
  peakUtcMs: number;
  partialEndUtcMs: number;
  /** Sun altitude at maximum in degrees (negative: below the horizon) */
  peakAltitude: number;
}

/** Solar eclipses seen from one place in a year (e.g. Berlin for "Sonnenfinsternis 2027"). */
export function localSolarEclipses(year: number, lat: number, lon: number, heightM = 0): LocalSolarEclipse[] {
  const [a, b] = yearBounds(year);
  const obs = new Observer(lat, lon, heightM);
  const out: LocalSolarEclipse[] = [];
  for (let e = SearchLocalSolarEclipse(new Date(a), obs); e.peak.time.date.getTime() < b; e = NextLocalSolarEclipse(e.peak.time, obs)) {
    out.push({
      kind: KIND[e.kind] as SolarEclipseKind,
      obscuration: e.obscuration,
      partialBeginUtcMs: e.partial_begin.time.date.getTime(),
      peakUtcMs: e.peak.time.date.getTime(),
      partialEndUtcMs: e.partial_end.time.date.getTime(),
      peakAltitude: e.peak.altitude,
    });
  }
  return out;
}

// ---------------------------------------------------------------- rise and set

/**
 * Next rise or set of the Sun or Moon after fromMs (UTC ms) at a place, upper limb on the horizon with standard
 * refraction (astronomy-engine SearchRiseSet). null when none occurs within limitDays.
 */
export function riseSet(body: 'sun' | 'moon', kind: 'rise' | 'set', lat: number, lon: number, fromMs: number, limitDays = 1, heightM = 0): number | null {
  const t = SearchRiseSet(body === 'sun' ? Body.Sun : Body.Moon, new Observer(lat, lon, heightM), kind === 'rise' ? +1 : -1, new Date(fromMs), limitDays);
  return t ? t.date.getTime() : null;
}

// ---------------------------------------------------------------- one call for the year pages

export interface YearEvents {
  year: number;
  moonPhases: MoonPhaseEvent[];
  ingresses: IngressEvent[];
  retrogrades: RetrogradePeriod[];
  eclipses: (SolarEclipseEvent | LunarEclipseEvent)[];
}

export function yearEvents(year: number): YearEvents {
  return { year, moonPhases: moonPhases(year), ingresses: yearIngresses(year), retrogrades: retrogradePeriods(year), eclipses: eclipses(year) };
}

/** Sun longitude helper for equinox checks. */
export function sunLon(ms: number): number {
  return norm360(longitude('sun', ms));
}
