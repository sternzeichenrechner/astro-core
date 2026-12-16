// Angles and house cusps, written from the spherical astronomy definitions.

import { SiderealTime, e_tilt } from 'astronomy-engine';
import { type TimeInput, toAstroTime } from './ephemeris.ts';
import { norm360 } from './zodiac.ts';

export type HouseSystem = 'placidus' | 'koch' | 'porphyry' | 'equal' | 'whole-sign';

/** Systems that are undefined above the polar circles and then use the polar fallback. */
export type PolarLimitedSystem = 'placidus' | 'koch';

export const HOUSE_SYSTEM_DE: Record<HouseSystem, string> = {
  placidus: 'Placidus',
  koch: 'Koch',
  porphyry: 'Porphyrius',
  equal: 'Äqual (vom Aszendenten)',
  'whole-sign': 'Ganzzeichen',
};

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const sin = (d: number) => Math.sin(d * D2R);
const cos = (d: number) => Math.cos(d * D2R);
const tan = (d: number) => Math.tan(d * D2R);
const atan2d = (y: number, x: number) => Math.atan2(y, x) * R2D;
const asind = (x: number) => Math.asin(x) * R2D;

export interface Angles {
  /** right ascension of the meridian (local apparent sidereal time in degrees) */
  ramc: number;
  /** true obliquity of the ecliptic, degrees */
  obliquity: number;
  asc: number;
  mc: number;
  dsc: number;
  ic: number;
}

/**
 * Ecliptic longitude rising on the eastern horizon for a given RAMC.
 *
 * The atan2 term gives one of the two ecliptic-horizon intersections. Below the polar circles
 * that is always the eastern one; above them it can be the western (setting) point. A point on
 * the horizon is in the east when its hour angle H = RAMC - RA has sin(H) < 0, so the other
 * intersection is taken when sin(H) > 0.
 */
export function ascFromRamc(ramc: number, lat: number, eps: number): number {
  const lon = norm360(atan2d(cos(ramc), -(sin(ramc) * cos(eps) + tan(lat) * sin(eps))));
  const ra = atan2d(sin(lon) * cos(eps), cos(lon));
  return sin(ramc - ra) > 0 ? norm360(lon + 180) : lon;
}

export function mcFromRamc(ramc: number, eps: number): number {
  return norm360(atan2d(sin(ramc), cos(ramc) * cos(eps)));
}

/** Ecliptic longitude of the point with a given right ascension. */
function lonFromRa(ra: number, eps: number): number {
  return norm360(atan2d(sin(ra), cos(ra) * cos(eps)));
}

function declOfLon(lon: number, eps: number): number {
  return asind(sin(eps) * sin(lon));
}

/** Local apparent sidereal time (degrees) and obliquity for an instant and east longitude. */
export function siderealFrame(time: TimeInput, lonEast: number): { ramc: number; obliquity: number } {
  const t = toAstroTime(time);
  const gast = SiderealTime(t) * 15;
  return { ramc: norm360(gast + lonEast), obliquity: e_tilt(t).tobl };
}

export function anglesAt(time: TimeInput, lat: number, lonEast: number): Angles {
  const { ramc, obliquity: eps } = siderealFrame(time, lonEast);
  const asc = ascFromRamc(ramc, lat, eps);
  const mc = mcFromRamc(ramc, eps);
  return { ramc, obliquity: eps, asc, mc, dsc: norm360(asc + 180), ic: norm360(mc + 180) };
}

export interface HouseResult {
  /** system requested */
  requested: HouseSystem;
  /** system actually used (can differ above the polar circles, see PolarLimitedSystem) */
  system: HouseSystem;
  /** true when a polar fallback was applied */
  fallback: boolean;
  /** cusps[0] is house 1 ... cusps[11] is house 12, ecliptic longitudes */
  cusps: number[];
}

/** Latitude limit for Placidus and Koch: 90 degrees minus the obliquity (about 66.56). */
export function polarLimit(eps: number): number {
  return 90 - eps;
}

function placidusCusp(ramc: number, lat: number, eps: number, house: 11 | 12 | 2 | 3): number | null {
  const f = house === 11 ? 1 / 3 : house === 12 ? 2 / 3 : house === 2 ? 2 / 3 : 1 / 3;
  const above = house === 11 || house === 12;
  // start guess: equal division of the equator
  let lon = lonFromRa(ramc + (house === 11 ? 30 : house === 12 ? 60 : house === 2 ? 120 : 150), eps);
  for (let k = 0; k < 100; k++) {
    const x = tan(lat) * tan(declOfLon(lon, eps));
    if (Math.abs(x) > 1) return null;
    const ad = asind(x);
    const ra = above ? ramc + f * (90 + ad) : ramc + 180 - f * (90 - ad);
    const next = lonFromRa(ra, eps);
    const diff = Math.abs(((next - lon + 540) % 360) - 180);
    lon = next;
    if (diff < 1e-9) return lon;
  }
  return lon;
}

function placidus(ramc: number, lat: number, eps: number, asc: number, mc: number): number[] | null {
  const c11 = placidusCusp(ramc, lat, eps, 11);
  const c12 = placidusCusp(ramc, lat, eps, 12);
  const c2 = placidusCusp(ramc, lat, eps, 2);
  const c3 = placidusCusp(ramc, lat, eps, 3);
  if (c11 === null || c12 === null || c2 === null || c3 === null) return null;
  return fromQuadrant(asc, c2, c3, mc, c11, c12);
}

function koch(ramc: number, lat: number, eps: number, asc: number, mc: number): number[] | null {
  const x = tan(lat) * tan(declOfLon(mc, eps));
  if (Math.abs(x) > 1) return null;
  const dsa = 90 + asind(x);
  const at = (k: number) => ascFromRamc(norm360(ramc + (k * dsa) / 3), lat, eps);
  return fromQuadrant(asc, at(1), at(2), mc, at(-2), at(-1));
}

function porphyry(asc: number, mc: number): number[] {
  const ic = norm360(mc + 180);
  const q1 = norm360(ic - asc); // houses 1..3 span from Asc to IC
  const q2 = norm360(asc - mc); // houses 10..12 span from MC to Asc
  const c2 = norm360(asc + q1 / 3);
  const c3 = norm360(asc + (2 * q1) / 3);
  const c11 = norm360(mc + q2 / 3);
  const c12 = norm360(mc + (2 * q2) / 3);
  return fromQuadrant(asc, c2, c3, mc, c11, c12);
}

function fromQuadrant(asc: number, c2: number, c3: number, mc: number, c11: number, c12: number): number[] {
  const opp = (x: number) => norm360(x + 180);
  return [asc, c2, c3, opp(mc), opp(c11), opp(c12), opp(asc), opp(c2), opp(c3), mc, c11, c12];
}

export interface HouseOptions {
  system?: HouseSystem;
  /** used when the requested system is undefined (polar latitudes). Default 'whole-sign'. */
  polarFallback?: Exclude<HouseSystem, PolarLimitedSystem>;
}

export function housesFromAngles(a: Angles, lat: number, opts: HouseOptions = {}): HouseResult {
  const requested = opts.system ?? 'placidus';
  const fb = opts.polarFallback ?? 'whole-sign';
  const run = (sys: HouseSystem): number[] | null => {
    switch (sys) {
      case 'placidus':
        return Math.abs(lat) >= polarLimit(a.obliquity) ? null : placidus(a.ramc, lat, a.obliquity, a.asc, a.mc);
      case 'koch':
        return Math.abs(lat) >= polarLimit(a.obliquity) ? null : koch(a.ramc, lat, a.obliquity, a.asc, a.mc);
      case 'porphyry':
        return porphyry(a.asc, a.mc);
      case 'equal':
        return Array.from({ length: 12 }, (_, k) => norm360(a.asc + 30 * k));
      case 'whole-sign': {
        const start = Math.floor(a.asc / 30) * 30;
        return Array.from({ length: 12 }, (_, k) => norm360(start + 30 * k));
      }
    }
  };
  const cusps = run(requested);
  if (cusps) return { requested, system: requested, fallback: false, cusps };
  return { requested, system: fb, fallback: true, cusps: run(fb)! };
}

export function houses(time: TimeInput, lat: number, lonEast: number, opts: HouseOptions = {}): { angles: Angles; houses: HouseResult } {
  const angles = anglesAt(time, lat, lonEast);
  return { angles, houses: housesFromAngles(angles, lat, opts) };
}

/** House number (1..12) of an ecliptic longitude given cusps. */
export function houseOf(lon: number, cusps: number[]): number {
  const l = norm360(lon);
  for (let h = 0; h < 12; h++) {
    const a = cusps[h]!;
    const b = cusps[(h + 1) % 12]!;
    const span = norm360(b - a);
    if (norm360(l - a) < span) return h + 1;
  }
  return 1;
}
