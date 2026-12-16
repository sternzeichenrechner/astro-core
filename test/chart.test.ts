// Reference charts from public sources and chart assembly behavior.

import { describe, expect, it } from 'vitest';
import '../src/time/tzdata-full.ts';
import { ascendantDistribution, aspects, computeChart } from '../src/chart.ts';
import { formatPositionDe } from '../src/zodiac.ts';

const arcmin = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180) * 60;
const lonOf = (deg: number, min: number, signIdx: number) => signIdx * 30 + deg + min / 60;

describe('public reference charts', () => {
  // Albert Einstein, 14.03.1879 11:30 local mean time, Ulm 48N23 10E00 (Astro-Databank data, AA rating).
  // Positions as published by astrotheme.com: Sun 23°30' Pisces,
  // Moon 14°32' Sagittarius, Ascendant 11°38' Cancer, MC 12°50' Pisces. Offset +0:40 is Ulm LMT.
  it('Einstein (LMT era, Ulm)', () => {
    const c = computeChart({
      year: 1879,
      month: 3,
      day: 14,
      time: { hour: 11, minute: 30 },
      place: { lat: 48 + 23 / 60, lon: 10, tz: 'Europe/Berlin', country: 'DE', admin1: '01', name: 'Ulm' },
    });
    expect(c.utcOffset.label).toBe('+00:40');
    expect(c.utcOffset.source).toBe('lmt');
    expect(c.notes).toContain('local-mean-time');
    const sun = c.bodies.find((b) => b.id === 'sun')!;
    const moon = c.bodies.find((b) => b.id === 'moon')!;
    expect(arcmin(sun.lon, lonOf(23, 30, 11))).toBeLessThan(1.5);
    expect(arcmin(moon.lon, lonOf(14, 32, 8))).toBeLessThan(2);
    expect(arcmin(c.angles!.asc, lonOf(11, 38, 3))).toBeLessThan(3);
    expect(arcmin(c.angles!.mc, lonOf(12, 50, 11))).toBeLessThan(3);
    expect(formatPositionDe(c.angles!.asc)).toMatch(/^11°3\d' Krebs$/);
    expect(sun.house).toBe(10);
    expect(moon.house).toBe(6);
  });

  // Basel 47N33 7E35, 08.08.1981 08:40. Switzerland's first summer with daylight saving time (+02:00).
  // Reference: Sun 15°38' Leo, Ascendant 11°01' Virgo.
  it('Basel in the first Swiss DST summer', () => {
    const c = computeChart({
      year: 1981,
      month: 8,
      day: 8,
      time: { hour: 8, minute: 40 },
      place: { lat: 47 + 33 / 60, lon: 7 + 35 / 60, tz: 'Europe/Zurich', country: 'CH', admin1: 'BS', name: 'Basel' },
    });
    expect(c.utcOffset.label).toBe('+02:00');
    expect(c.utcOffset.isDst).toBe(true);
    expect(c.utcIso).toBe('1981-08-08T06:40:00.000Z');
    expect(arcmin(c.bodies.find((b) => b.id === 'sun')!.lon, lonOf(15, 38, 4))).toBeLessThan(1.5);
    expect(arcmin(c.angles!.asc, lonOf(11, 1, 5))).toBeLessThan(3);
  });
});

describe('unknown birth time', () => {
  it('drops angles and houses and gives sign ranges over the day', () => {
    const c = computeChart({ year: 1990, month: 3, day: 14, time: null, place: { lat: 52.52, lon: 13.405, tz: 'Europe/Berlin', country: 'DE', admin1: '16' } });
    expect(c.timeKnown).toBe(false);
    expect(c.angles).toBeNull();
    expect(c.houses).toBeNull();
    expect(c.notes).toContain('time-unknown');
    const moon = c.bodies.find((b) => b.id === 'moon')!;
    expect(moon.house).toBeUndefined();
    expect(moon.dayRange).toBeDefined();
    const dr = moon.dayRange!;
    expect(dr.signs.length).toBeGreaterThanOrEqual(1);
    // Moon moves about 13 degrees a day, never more than two signs in one day.
    expect(dr.signs.length).toBeLessThanOrEqual(2);
    expect(dr.ingressesUtcMs.length).toBe(dr.signs.length - 1);
    for (const b of c.bodies) expect(b.dayRange).toBeDefined();
  });

  it('finds a day with a Moon ingress and reports the ingress instant', () => {
    let found = false;
    for (let d = 1; d <= 5 && !found; d++) {
      const c = computeChart({ year: 2000, month: 1, day: d, time: null, place: { lat: 48.14, lon: 11.58, tz: 'Europe/Berlin', country: 'DE', admin1: '02' } });
      const dr = c.bodies.find((b) => b.id === 'moon')!.dayRange!;
      if (dr.signs.length === 2) {
        found = true;
        expect(dr.start).not.toBe(dr.end);
        expect(dr.ingressesUtcMs[0]).toBeGreaterThan(Date.UTC(1999, 11, 31, 22));
      }
    }
    expect(found).toBe(true);
  });
});

describe('houses and options', () => {
  it('polar latitude falls back for Placidus and Koch', () => {
    const c = computeChart({ year: 1990, month: 6, day: 1, time: { hour: 12, minute: 0 }, place: { lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' }, houseSystem: 'placidus' });
    expect(c.houses!.fallback).toBe(true);
    expect(c.houses!.system).toBe('whole-sign');
    expect(c.notes).toContain('polar-house-fallback');
    const k = computeChart({ year: 1990, month: 6, day: 1, time: { hour: 12, minute: 0 }, place: { lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' }, houseSystem: 'koch', polarFallback: 'porphyry' });
    expect(k.houses!.system).toBe('porphyry');
  });

  it('flags ambiguous wall time and honors a user-confirmed offset', () => {
    const base = { year: 2001, month: 10, day: 28, time: { hour: 2, minute: 30 }, place: { lat: 48.21, lon: 16.37, tz: 'Europe/Vienna', country: 'AT' } };
    const c = computeChart(base);
    expect(c.timeStatus).toBe('ambiguous');
    expect(c.notes).toContain('dst-ambiguous');
    expect(c.notes).toContain('changeover-day');
    expect(c.alternatives.map((a) => a.offsetLabel)).toEqual(['+02:00', '+01:00']);
    const o = computeChart({ ...base, utcOffsetOverrideSec: 3600 });
    expect(o.timeStatus).toBe('override');
    expect(o.utcIso).toBe('2001-10-28T01:30:00.000Z');
  });

  it('every body gets a house 1..12 for a known time', () => {
    const c = computeChart({ year: 1985, month: 5, day: 20, time: { hour: 6, minute: 15 }, place: { lat: 50.94, lon: 6.96, tz: 'Europe/Berlin', country: 'DE', admin1: '07' }, houseSystem: 'koch' });
    for (const b of c.bodies) expect(b.house).toBeGreaterThanOrEqual(1);
    for (const b of c.bodies) expect(b.house).toBeLessThanOrEqual(12);
  });
});

describe('ascendant distribution for a time window', () => {
  it('shares sum to 1 and a 4-hour window covers at least two signs', () => {
    const d = ascendantDistribution({ year: 1995, month: 7, day: 10, place: { lat: 53.55, lon: 9.99, tz: 'Europe/Berlin', country: 'DE', admin1: '04' } }, { hour: 12, minute: 0 }, { hour: 16, minute: 0 });
    const sum = d.reduce((s, x) => s + x.share, 0);
    expect(sum).toBeCloseTo(1, 9);
    expect(d.length).toBeGreaterThanOrEqual(2);
  });
});

describe('aspects', () => {
  it('detects exact and out-of-orb aspects', () => {
    const a = aspects([
      { id: 'a', lon: 10 },
      { id: 'b', lon: 130.5 },
      { id: 'c', lon: 280 },
    ]);
    expect(a.find((x) => x.a === 'a' && x.b === 'b')?.type).toBe('trine');
    expect(a.find((x) => x.a === 'a' && x.b === 'c')?.type).toBe('square');
    expect(a.find((x) => x.a === 'b' && x.b === 'c')).toBeUndefined(); // 149.5 degrees
  });
});
