// The angle helpers every other file builds on.

import { describe, expect, it } from 'vitest';
import { angleDiff, formatPositionDe, norm360, signOf, zodiacPosition } from '../src/zodiac.ts';

describe('norm360', () => {
  it('never returns 360: a tiny negative angle is 0', () => {
    for (const x of [-1e-13, -1e-14, -1e-15, -1e-20, -1e-300, -Number.MIN_VALUE]) {
      expect(norm360(x)).toBeGreaterThanOrEqual(0);
      expect(norm360(x)).toBeLessThan(360);
    }
    expect(norm360(-1e-15)).toBe(0);
    // the largest angle below 360 stays what it is
    expect(norm360(-1e-13)).toBe(360 - 1e-13);
  });

  it('returns what it returned before for every other angle', () => {
    const before = (x: number) => {
      const r = x % 360;
      return r < 0 ? r + 360 : r;
    };
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 200_000; k++) {
      const x = (next() - 0.5) * 10 ** (k % 9);
      const old = before(x);
      if (old < 360) expect(norm360(x) === old).toBe(true);
    }
    for (const x of [0, -360, 360, -720, 359.999999, -0.000001, 1e9, -1e9]) expect(norm360(x) === before(x)).toBe(true);
    expect(norm360(Number.NaN)).toBeNaN();
    expect(norm360(Infinity)).toBeNaN();
  });

  it('a point a rounding error before 0 degrees Aries is 0 degrees Aries, not 360', () => {
    expect(zodiacPosition(-1e-15)).toMatchObject({ lon: 0, sign: 'aries', degInSign: 0, deg: 0, min: 0, sec: 0 });
    expect(formatPositionDe(-1e-15)).toBe("0°00' Widder");
    expect(signOf(-1e-15)).toBe('aries');
    expect(angleDiff(0, 1e-15)).toBe(0);
  });
});
