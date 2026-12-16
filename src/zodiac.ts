export const SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const;
export type Sign = (typeof SIGNS)[number];

/** German display names. */
export const SIGN_DE: Record<Sign, string> = {
  aries: 'Widder',
  taurus: 'Stier',
  gemini: 'Zwillinge',
  cancer: 'Krebs',
  leo: 'Löwe',
  virgo: 'Jungfrau',
  libra: 'Waage',
  scorpio: 'Skorpion',
  sagittarius: 'Schütze',
  capricorn: 'Steinbock',
  aquarius: 'Wassermann',
  pisces: 'Fische',
};

export const ELEMENT: Record<Sign, 'fire' | 'earth' | 'air' | 'water'> = {
  aries: 'fire',
  taurus: 'earth',
  gemini: 'air',
  cancer: 'water',
  leo: 'fire',
  virgo: 'earth',
  libra: 'air',
  scorpio: 'water',
  sagittarius: 'fire',
  capricorn: 'earth',
  aquarius: 'air',
  pisces: 'water',
};

export const MODALITY: Record<Sign, 'cardinal' | 'fixed' | 'mutable'> = {
  aries: 'cardinal',
  taurus: 'fixed',
  gemini: 'mutable',
  cancer: 'cardinal',
  leo: 'fixed',
  virgo: 'mutable',
  libra: 'cardinal',
  scorpio: 'fixed',
  sagittarius: 'mutable',
  capricorn: 'cardinal',
  aquarius: 'fixed',
  pisces: 'mutable',
};

/** Normalizes an angle to [0, 360). */
export function norm360(x: number): number {
  const r = x % 360;
  // a tiny negative angle plus 360 rounds to exactly 360, the second % makes it 0 and changes no other value
  return r < 0 ? (r + 360) % 360 : r;
}

/** Signed smallest difference a - b in (-180, 180]. */
export function angleDiff(a: number, b: number): number {
  let d = norm360(a - b);
  if (d > 180) d -= 360;
  return d;
}

export function signIndex(lon: number): number {
  return Math.floor(norm360(lon) / 30) % 12;
}

export function signOf(lon: number): Sign {
  return SIGNS[signIndex(lon)]!;
}

export interface ZodiacPosition {
  /** ecliptic longitude 0..360 */
  lon: number;
  sign: Sign;
  /** degree within sign, 0..30 (fractional) */
  degInSign: number;
  /** whole degree, minute and second within the sign (truncated, as in ephemerides) */
  deg: number;
  min: number;
  sec: number;
}

export function zodiacPosition(lon: number): ZodiacPosition {
  const l = norm360(lon);
  const inSign = l - signIndex(l) * 30;
  const totalSec = Math.floor(inSign * 3600 + 1e-7);
  return { lon: l, sign: signOf(l), degInSign: inSign, deg: Math.floor(totalSec / 3600), min: Math.floor((totalSec % 3600) / 60), sec: totalSec % 60 };
}

/** "23°30' Fische" style label (German sign name). */
export function formatPositionDe(lon: number): string {
  const p = zodiacPosition(lon);
  return `${p.deg}°${String(p.min).padStart(2, '0')}' ${SIGN_DE[p.sign]}`;
}
