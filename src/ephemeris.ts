// Geocentric apparent tropical positions (true equinox and ecliptic of date).
// Planets via astronomy-engine (MIT). Lunar nodes and Lilith from own formulas.

import { AstroTime, Body, Ecliptic, GeoMoonState, GeoVector, RotateState, Rotation_EQJ_ECT, e_tilt } from 'astronomy-engine';
import { type Sign, norm360, signOf, zodiacPosition } from './zodiac.ts';

export const PLANETS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
export const POINTS = ['meanNode', 'trueNode', 'meanLilith'] as const;
export type Planet = (typeof PLANETS)[number];
export type CalcPoint = (typeof POINTS)[number];
export type BodyId = Planet | CalcPoint;
export const ALL_BODIES: readonly BodyId[] = [...PLANETS, ...POINTS];

export const BODY_DE: Record<BodyId, string> = {
  sun: 'Sonne',
  moon: 'Mond',
  mercury: 'Merkur',
  venus: 'Venus',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  uranus: 'Uranus',
  neptune: 'Neptun',
  pluto: 'Pluto',
  meanNode: 'Mondknoten (mittlerer)',
  trueNode: 'Mondknoten (wahrer)',
  meanLilith: 'Lilith (mittlere)',
};

const AE_BODY: Record<Planet, Body> = {
  sun: Body.Sun,
  moon: Body.Moon,
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
  pluto: Body.Pluto,
};

export interface BodyPosition {
  id: BodyId;
  /** ecliptic longitude of date, degrees 0..360 */
  lon: number;
  /** ecliptic latitude, degrees (0 for the nodes) */
  lat: number;
  /** longitude speed in degrees per day */
  speed: number;
  retrograde: boolean;
  sign: Sign;
  /** degree within sign 0..30 */
  degInSign: number;
}

/** Accepts a JS Date, UTC milliseconds, or an AstroTime. */
export type TimeInput = Date | number | AstroTime;

export function toAstroTime(t: TimeInput): AstroTime {
  if (t instanceof AstroTime) return t;
  return new AstroTime(typeof t === 'number' ? new Date(t) : t);
}

/** Julian centuries of TT since J2000.0. */
function centuriesTT(t: AstroTime): number {
  return t.tt / 36525;
}

function nutationLon(t: AstroTime): number {
  // e_tilt().dpsi is in arcseconds.
  return e_tilt(t).dpsi / 3600;
}

/** Mean ascending lunar node (Meeus, Astronomical Algorithms 2nd ed., eq. 47.7), apparent (plus nutation). */
export function meanNodeLon(t: AstroTime): number {
  const T = centuriesTT(t);
  const om = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441 - (T * T * T * T) / 60616000;
  return norm360(om + nutationLon(t));
}

/** Mean inclination of the lunar orbit to the ecliptic, degrees. */
const MOON_INCLINATION = 5.1453964;

/**
 * Mean lunar apogee, "Black Moon Lilith": Meeus ch. 47 mean perigee + 180 degrees,
 * measured along the mean lunar orbit and projected onto the ecliptic, apparent.
 * The projection matters by up to about 7 arcminutes.
 */
export function meanLilith(t: AstroTime): { lon: number; lat: number } {
  const T = centuriesTT(t);
  const T2 = T * T;
  const perigee = 83.3532465 + 4069.0137287 * T - 0.01032 * T2 - (T2 * T) / 80053 + (T2 * T2) / 18999000;
  const om = 125.0445479 - 1934.1362891 * T + 0.0020754 * T2 + (T2 * T) / 467441 - (T2 * T2) / 60616000;
  const u = ((perigee + 180 - om) * Math.PI) / 180;
  const i = (MOON_INCLINATION * Math.PI) / 180;
  const lon = om + (Math.atan2(Math.sin(u) * Math.cos(i), Math.cos(u)) * 180) / Math.PI;
  const lat = (Math.asin(Math.sin(u) * Math.sin(i)) * 180) / Math.PI;
  return { lon: norm360(lon + nutationLon(t)), lat };
}

export function meanLilithLon(t: AstroTime): number {
  return meanLilith(t).lon;
}

/** True (osculating) ascending node of the Moon's geocentric orbit, true ecliptic of date. */
export function trueNodeLon(t: AstroTime): number {
  const s = RotateState(Rotation_EQJ_ECT(t), GeoMoonState(t));
  // angular momentum h = r x v; ascending node direction n = z x h = (-h.y, h.x, 0)
  const hx = s.y * s.vz - s.z * s.vy;
  const hy = s.z * s.vx - s.x * s.vz;
  return norm360((Math.atan2(hx, -hy) * 180) / Math.PI);
}

function rawLonLat(id: BodyId, t: AstroTime): { lon: number; lat: number } {
  switch (id) {
    case 'meanNode':
      return { lon: meanNodeLon(t), lat: 0 };
    case 'trueNode':
      return { lon: trueNodeLon(t), lat: 0 };
    case 'meanLilith':
      return meanLilith(t);
    default: {
      const ec = Ecliptic(GeoVector(AE_BODY[id], t, true));
      return { lon: norm360(ec.elon), lat: ec.elat };
    }
  }
}

/** Ecliptic longitude only (fast path for searches). */
export function longitude(id: BodyId, time: TimeInput): number {
  return rawLonLat(id, toAstroTime(time)).lon;
}

/** Longitude speed in degrees per day (central difference over +-1 hour). */
export function speed(id: BodyId, time: TimeInput): number {
  const t = toAstroTime(time);
  const h = 1 / 24;
  const a = rawLonLat(id, t.AddDays(-h)).lon;
  const b = rawLonLat(id, t.AddDays(h)).lon;
  let d = b - a;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d / (2 * h);
}

export function bodyPosition(id: BodyId, time: TimeInput): BodyPosition {
  const t = toAstroTime(time);
  const { lon, lat } = rawLonLat(id, t);
  const sp = speed(id, t);
  const z = zodiacPosition(lon);
  // meanNode/meanLilith/trueNode: retrograde flag reflects actual motion (mean node always retrograde).
  return { id, lon, lat, speed: sp, retrograde: sp < 0, sign: signOf(lon), degInSign: z.degInSign };
}

export function allPositions(time: TimeInput, bodies: readonly BodyId[] = ALL_BODIES): BodyPosition[] {
  const t = toAstroTime(time);
  return bodies.map((b) => bodyPosition(b, t));
}

/** Sun sign at an instant (for cusp birthdays the hour matters). */
export function sunSignAt(time: TimeInput): Sign {
  return signOf(longitude('sun', time));
}
