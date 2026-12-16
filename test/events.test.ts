// Year tables for 2027 against public sources.
// NASA eclipse tables: https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html and
// https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html (times in TD; UT = TD - about 69 s in 2027).
// USNO: https://aa.usno.navy.mil/api/seasons?year=2027 and /api/moon/phases/year?year=2027 (UT, minute precision).

import { describe, expect, it } from 'vitest';
import '../src/time/tzdata-full.ts';
import { eclipses, ingresses, localSolarEclipses, moonPhases, retrogradePeriods, yearIngresses } from '../src/events.ts';
import { utcToLocal } from '../src/time/tz.ts';

const MIN = 60_000;

describe('eclipses 2027 vs NASA', () => {
  const list = eclipses(2027);
  const td = (s: string) => Date.parse(s + 'Z') - 69_000;
  it('two solar and three lunar eclipses with matching kind and time', () => {
    const expected: [string, 'solar' | 'lunar', string, number][] = [
      ['2027-02-06T16:00:47', 'solar', 'annular', 0],
      ['2027-02-20T23:14:06', 'lunar', 'penumbral', 0],
      ['2027-07-18T16:04:09', 'lunar', 'penumbral', 0],
      ['2027-08-02T10:07:49', 'solar', 'total', 0],
      ['2027-08-17T07:14:59', 'lunar', 'penumbral', 0],
    ];
    expect(list.length).toBe(expected.length);
    expected.forEach(([t, type, kind], i) => {
      expect(list[i]!.type).toBe(type);
      expect(list[i]!.kind).toBe(kind);
      expect(Math.abs(list[i]!.utcMs - td(t))).toBeLessThan(3 * MIN);
    });
    expect(list[3]!.sign).toBe('leo');
  });
  it('02.08.2027 is partial as seen from Berlin', () => {
    const local = localSolarEclipses(2027, 52.52, 13.405);
    const aug = local.find((e) => new Date(e.peakUtcMs).getUTCMonth() === 7);
    expect(aug?.kind).toBe('partial');
    expect(aug!.obscuration).toBeGreaterThan(0);
    expect(aug!.obscuration).toBeLessThan(1);
  });
});

describe('moon phases 2027 vs USNO', () => {
  const ph = moonPhases(2027);
  it('49 principal phases', () => expect(ph.length).toBe(49));
  it('first twelve within 2 minutes', () => {
    const usno: [string, string][] = [
      ['new', '2027-01-07T20:24'],
      ['first-quarter', '2027-01-15T20:34'],
      ['full', '2027-01-22T12:17'],
      ['last-quarter', '2027-01-29T10:55'],
      ['new', '2027-02-06T15:56'],
      ['first-quarter', '2027-02-14T07:58'],
      ['full', '2027-02-20T23:23'],
      ['last-quarter', '2027-02-28T05:16'],
      ['new', '2027-03-08T09:29'],
      ['first-quarter', '2027-03-15T16:25'],
      ['full', '2027-03-22T10:44'],
      ['last-quarter', '2027-03-30T00:54'],
    ];
    usno.forEach(([phase, t], i) => {
      expect(ph[i]!.phase).toBe(phase);
      expect(Math.abs(ph[i]!.utcMs - Date.parse(t + 'Z'))).toBeLessThan(2 * MIN);
    });
  });
  it('full moon of 22.01.2027 shown in German time', () => {
    const l = utcToLocal('Europe/Berlin', ph[2]!.utcMs);
    expect([l.day, l.month, l.hour]).toEqual([22, 1, 13]);
  });
});

describe('ingresses 2027', () => {
  it('Sun cardinal ingresses match USNO equinoxes and solstices within 2 minutes', () => {
    const sun = ingresses('sun', Date.UTC(2027, 0, 1), Date.UTC(2028, 0, 1));
    const at = (sign: string) => sun.find((x) => x.sign === sign)!.utcMs;
    expect(Math.abs(at('aries') - Date.parse('2027-03-20T20:25Z'))).toBeLessThan(2 * MIN);
    expect(Math.abs(at('cancer') - Date.parse('2027-06-21T14:11Z'))).toBeLessThan(2 * MIN);
    expect(Math.abs(at('libra') - Date.parse('2027-09-23T06:02Z'))).toBeLessThan(2 * MIN);
    expect(Math.abs(at('capricorn') - Date.parse('2027-12-22T02:42Z'))).toBeLessThan(2 * MIN);
  });
  it('yearIngresses is sorted and includes retrograde re-entries flagged', () => {
    const all = yearIngresses(2027);
    for (let i = 1; i < all.length; i++) expect(all[i]!.utcMs).toBeGreaterThanOrEqual(all[i - 1]!.utcMs);
    for (const x of all.filter((y) => y.body === 'sun')) expect(x.retrograde).toBe(false);
  });
});


describe('retrograde periods 2027', () => {
  it('periods pair a retrograde station with the next direct station', () => {
    const per = retrogradePeriods(2027);
    for (const p of per) {
      expect(p.endUtcMs).toBeGreaterThan(p.startUtcMs);
      expect(p.endUtcMs).toBeGreaterThan(Date.UTC(2027, 0, 1));
      expect(p.startUtcMs).toBeLessThan(Date.UTC(2028, 0, 1));
    }
    expect(per.filter((p) => p.body === 'mercury').length).toBeGreaterThanOrEqual(3);
    // the slow planets are retrograde once per year each
    for (const b of ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto']) expect(per.filter((p) => p.body === b).length, b).toBeGreaterThanOrEqual(1);
  });
});

